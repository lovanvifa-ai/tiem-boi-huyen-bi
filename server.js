
const express = require("express");
const path = require("path");
const OpenAI = require("openai");

const app = express();
const PORT = process.env.PORT || 10000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

let queue = [];
let currentGuest = null;
let tiktokStatus = "Đang chuẩn bị kết nối TikTok LIVE";
let tiktokConnection = null;

function sendState(res) {
  res.json({ ok: true, queue, currentGuest, tiktokStatus });
}

function addGuest(guest, priority = false) {
  if (priority) queue.unshift(guest);
  else queue.push(guest);

  if (queue.length > 100) queue.pop();
}

async function connectTikTok() {
  try {
    const username = (
      process.env.TIKTOK_USERNAME || "vitieubao2012"
    ).replace("@", "").trim();

    tiktokStatus = "Đang kết nối @" + username;

    const library = await import("tiktok-live-connector");
    const TikTokLiveConnection =
      library.TikTokLiveConnection ||
      library.default?.TikTokLiveConnection;

    if (!TikTokLiveConnection) {
      throw new Error("Không tìm thấy TikTokLiveConnection");
    }

    tiktokConnection = new TikTokLiveConnection(username, {
      processInitialData: false,
      enableExtendedGiftInfo: true
    });

    tiktokConnection.on("connected", () => {
      tiktokStatus = "Đã kết nối TikTok LIVE @" + username;
      console.log(tiktokStatus);
    });

    tiktokConnection.on("disconnected", () => {
      tiktokStatus = "TikTok LIVE đã ngắt kết nối";
      console.log(tiktokStatus);
    });

    tiktokConnection.on("error", (error) => {
      console.error("TikTok error:", error.message);
      tiktokStatus = "Lỗi kết nối TikTok: " + error.message;
    });

    tiktokConnection.on("chat", (data) => {
      const comment = String(data.comment || "").trim();
      const user = data.user?.uniqueId ||
        data.user?.nickname || "Khách";

      if (!comment) return;

      // Chỉ nhận bình luận hỏi bói hoặc có dấu hỏi
      if (!/[?？]|bói|xem|!boi/i.test(comment)) return;

      addGuest({
        username: String(user).slice(0, 40),
        giftName: "Bình luận TikTok",
        diamonds: 0,
        question: comment
      });

      console.log("Câu hỏi:", user, comment);
    });

    tiktokConnection.on("gift", (data) => {
      // Chờ quà theo chuỗi kết thúc để tránh thêm trùng
      const giftType = Number(data.giftType || 0);
      const repeatEnd = data.repeatEnd;

      if (giftType === 1 &&
          repeatEnd !== true &&
          repeatEnd !== 1) return;

      const user = data.user?.uniqueId ||
        data.user?.nickname || "Khách";

      const giftInfo = data.extendedGiftInfo || {};
      const giftName = giftInfo.name ||
        data.giftName || ("Quà TikTok " + (data.giftId || ""));

      const diamonds = Number(
        giftInfo.diamondCount || data.diamondCount || 0
      );

      addGuest({
        username: String(user).slice(0, 40),
        giftName: String(giftName).slice(0, 60),
        diamonds,
        question: "Hãy xem vận may hôm nay cho tôi."
      }, true);

      console.log("Quà:", user, giftName, diamonds);
    });

    await tiktokConnection.connect();

  } catch (error) {
    tiktokStatus = "Chưa kết nối được TikTok: " + error.message;
    console.error("TikTok connection error:", error);
  }
}

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/health", (req, res) => {
  res.json({ ok: true, game: "Tiệm Bói Huyền Bí 3D" });
});

app.get("/api/status", (req, res) => {
  sendState(res);
});

app.post("/api/gift", (req, res) => {
  addGuest({
    username: String(req.body.username || "Khách").slice(0, 40),
    giftName: String(req.body.giftName || "Quà thử").slice(0, 60),
    diamonds: Number(req.body.diamonds) || 0,
    question: "Hãy xem vận may hôm nay cho tôi."
  }, true);

  sendState(res);
});

app.post("/api/next", (req, res) => {
  if (!currentGuest && queue.length) {
    currentGuest = queue.shift();
  }
  sendState(res);
});

app.post("/api/finish", (req, res) => {
  currentGuest = null;
  sendState(res);
});

app.post("/api/clear", (req, res) => {
  queue = [];
  sendState(res);
});

app.post("/api/fortune", async (req, res) => {
  const question = String(req.body.question || "").slice(0, 1000);

  if (!question.trim()) {
    return res.status(400).json({ error: "Chưa có câu hỏi." });
  }

  if (!openai) {
    return res.json({
      answer: "🔮 Quả cầu pha lê gửi lời chúc may mắn! Hãy tự tin và đón nhận những điều tốt đẹp nhé!"
    });
  }

  try {
    const result = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: "Bạn là thầy bói trẻ trong Tiệm Bói Huyền Bí. Trả lời bằng tiếng Việt, giọng nam trẻ, vui vẻ, huyền bí, ấm áp. Xem bói chỉ để giải trí, không khẳng định tương lai."
        },
        { role: "user", content: question }
      ]
    });

    res.json({
      answer: result.choices[0].message.content ||
        "Chúc bạn gặp nhiều may mắn!"
    });
  } catch (error) {
    console.error("AI error:", error.message);
    res.status(500).json({
      error: "AI gặp lỗi. Hãy kiểm tra OPENAI_API_KEY trên Render."
    });
  }
});

app.use("/api", (req, res) => {
  res.status(404).json({ error: "API không tồn tại: " + req.path });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("Tiệm Bói Huyền Bí đang chạy tại cổng " + PORT);
  connectTikTok();
});
