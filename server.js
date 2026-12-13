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
let busy = false;

function broadcast(data) {
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(data));
    }
  });
}

app.get("/", (req, res) => {
  res.sendFile(__dirname + "/public/index.html");
});

app.get("/health", (req, res) => {
  res.json({ ok: true, game: "Tiệm Bói Huyền Bí 3D" });
});

app.get("/api/status", (req, res) => {
  res.json({
    liveStatus: "Máy chủ đang chạy",
    queueLength: queue.length,
    aiReady: !!openai
  });
});

app.post("/api/ask", (req, res) => {
  const question = String(req.body.question || "").slice(0, 500);
  const nickname = String(req.body.nickname || "Khách").slice(0, 40);

  if (!question.trim()) {
    return res.status(400).json({ error: "Bạn chưa nhập câu hỏi" });
  }

  queue.push({ question, nickname });
  res.json({ ok: true, message: "Đã nhận câu hỏi của " + nickname });
  processQueue();
});

async function processQueue() {
  if (busy || queue.length === 0) return;

  busy = true;
  const item = queue.shift();

  try {
    let answer = "Xin chào " + item.nickname +
      "! Chúc bạn có một ngày thật may mắn.";

    if (openai) {
      const result = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: "Bạn là thầy bói trẻ vui vẻ trong game Tiệm Bói Huyền Bí. Trả lời tiếng Việt ngắn gọn, chỉ xem bói giải trí, không khẳng định tương lai."
          },
          { role: "user", content: item.question }
        ]
      });

      answer = result.choices[0].message.content || answer;
    }

    broadcast({
      type: "answer",
      nickname: item.nickname,
      answer
    });
  } catch (error) {
    broadcast({
      type: "error",
      message: "AI đang gặp lỗi, hãy kiểm tra API Key."
    });
  }

  busy = false;
  setTimeout(processQueue, 1000);
}

server.listen(PORT, "0.0.0.0", () => {
  console.log("Tiệm Bói Huyền Bí đang chạy ở cổng " + PORT);
});
