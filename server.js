
const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const OpenAI = require("openai");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.json());
app.use(express.static("public"));

const PORT = process.env.PORT || 10000;
const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

let queue = [];
let currentGuest = null;
let nextId = 1;
let tiktokStatus = "disconnected";

function broadcast() {
  const data = JSON.stringify({
    type: "update",
    queue,
    currentGuest,
    tiktokStatus
  });

  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  });
}

function addGuest(username, giftName = "Khách đặt lịch", diamonds = 0) {
  const guest = {
    id: nextId++,
    username,
    giftName,
    diamonds,
    question: "",
    createdAt: Date.now()
  };

  queue.push(guest);
  queue.sort((a, b) => b.diamonds - a.diamonds);
  broadcast();
  return guest;
}

app.get("/api/health", (req, res) => {
  res.json({ status: "online" });
});

app.get("/api/status", (req, res) => {
  res.json({ status: "online", tiktokStatus, queue, currentGuest });
});

app.post("/api/gift", (req, res) => {
  const guest = addGuest(
    req.body.username || "Khách TikTok",
    req.body.giftName || "Quà LIVE",
    Number(req.body.diamonds) || 0
  );
  res.json({ success: true, guest });
});

app.post("/api/next", (req, res) => {
  if (currentGuest) {
    return res.json({ success: false, message: "Đang xem khách hiện tại" });
  }

  currentGuest = queue.shift() || null;
  broadcast();
  res.json({ success: true, currentGuest });
});

app.post("/api/finish", (req, res) => {
  currentGuest = null;
  broadcast();
  res.json({ success: true });
});

app.post("/api/clear", (req, res) => {
  queue = [];
  currentGuest = null;
  broadcast();
  res.json({ success: true });
});

app.post("/api/fortune", async (req, res) => {
  if (!openai) {
    return res.status(503).json({
      error: "Chưa cài OPENAI_API_KEY trên Render"
    });
  }

  try {
    const result = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: "Bạn là thầy bói huyền bí vui vẻ. Hãy xem bói giải trí bằng tiếng Việt, không khẳng định tương lai chắc chắn, không đưa ra lời khuyên nguy hiểm."
        },
        {
          role: "user",
          content: String(req.body.question || "Hãy xem vận may hôm nay cho tôi.")
        }
      ]
    });

    res.json({
      success: true,
      answer: result.choices[0].message.content
    });
  } catch (error) {
    console.error("OpenAI error:", error.status, error.message);
    res.status(500).json({ error: "AI đang bận, hãy thử lại." });
  }
});

const LIVE_ID = process.env.TIKTOK_USERNAME || "vitieubao2012";

async function connectTikTok() {
  try {
    const { TikTokLiveConnection, WebcastEvent } =
      require("tiktok-live-connector");

    const live = new TikTokLiveConnection(LIVE_ID);

    live.on(WebcastEvent.GIFT, data => {
      const gift = data.giftDetails || {};
      const diamonds = Number(gift.diamondCount || 0);
      const username = data.user?.uniqueId || "Khách TikTok";
      const giftName = gift.giftName || "Quà LIVE";

      if (data.giftType === 1 && !data.repeatEnd) return;

      addGuest(username, giftName, diamonds);
    });

    live.on("connected", () => {
      tiktokStatus = "connected";
      broadcast();
      console.log("TikTok LIVE connected");
    });

    live.on("disconnected", () => {
      tiktokStatus = "disconnected";
      broadcast();
    });

    live.on("error", error => {
      console.error("TikTok error:", error.message);
      tiktokStatus = "error";
      broadcast();
    });

    await live.connect();
  } catch (error) {
    console.error("TikTok connection error:", error.message);
    tiktokStatus = "error";
    broadcast();
  }
}

server.listen(PORT, () => {
  console.log("TIEM BOI HUYEN BI running on port " + PORT);
  connectTikTok();
});
