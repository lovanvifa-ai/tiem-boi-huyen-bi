
const express = require("express");
const http = require("http");
const path = require("path");
const OpenAI = require("openai");

const app = express();
const server = http.createServer(app);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 10000;

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

let queue = [];
let currentGuest = null;

let tiktokStatus = "Chưa kết nối TikTok LIVE";

function sendState(res) {
  res.json({
    ok: true,
    queue,
    currentGuest,
    tiktokStatus
  });
}

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    game: "Tiệm Bói Huyền Bí 3D"
  });
});

app.get("/api/status", (req, res) => {
  sendState(res);
});

// Thêm khách hoặc quà thử nghiệm
app.post("/api/gift", (req, res) => {
  const guest = {
    username: String(req.body.username || "Khách").slice(0, 40),
    giftName: String(req.body.giftName || "Quà tặng").slice(0, 60),
    diamonds: Number(req.body.diamonds) || 0,
    question: "Hãy xem vận may hôm nay cho tôi."
  };

  queue.unshift(guest);
  sendState(res);
});

// Gọi khách tiếp theo
app.post("/api/next", (req, res) => {
  if (!currentGuest && queue.length > 0) {
    currentGuest = queue.shift();
  }

  sendState(res);
});

// Kết thúc lượt
app.post("/api/finish", (req, res) => {
  currentGuest = null;
  sendState(res);
});

// Xóa hàng chờ
app.post("/api/clear", (req, res) => {
  queue = [];
  sendState(res);
});

// Xin lời tiên đoán AI
app.post("/api/fortune", async (req, res) => {
  const question = String(req.body.question || "").slice(0, 1000);

  if (!question.trim()) {
    return res.status(400).json({
      error: "Chưa có câu hỏi."
    });
  }

  if (!openai) {
    return res.json({
      answer: "🔮 Quả cầu pha lê gửi lời chúc may mắn! Hãy luôn tự tin, chăm chỉ và tin vào những điều tốt đẹp nhé!"
    });
  }

  try {
    const result = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: "Bạn là thầy bói trẻ trong Tiệm Bói Huyền Bí. Nói tiếng Việt, giọng vui vẻ, huyền bí, ngắn gọn. Chỉ xem bói giải trí, không khẳng định tương lai."
        },
        {
          role: "user",
          content: question
        }
      ]
    });

    res.json({
      answer: result.choices[0].message.content ||
        "Chúc bạn gặp nhiều may mắn!"
    });
  } catch (error) {
    console.error("AI error:", error.message);

    res.status(500).json({
      error: "AI đang gặp lỗi. Hãy kiểm tra OPENAI_API_KEY trên Render."
    });
  }
});

// API không tồn tại luôn trả JSON
app.use("/api", (req, res) => {
  res.status(404).json({
    error: "API không tồn tại: " + req.path
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("Tiệm Bói Huyền Bí đang chạy tại cổng " + PORT);
});
