
const express = require("express");
const path = require("path");

const app = express();

app.use(express.json({ limit: "20kb" }));

// Phục vụ giao diện game
app.use(express.static(__dirname));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Kiểm tra máy chủ
app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    game: "TIỆM BÓI HUYỀN BÍ"
  });
});

// AI xem bói
app.post("/api/fortune", async (req, res) => {
  try {
    const name = String(req.body.name || "Quý khách").slice(0, 60);
    const question = String(req.body.question || "").trim();

    if (!question || question.length > 1000) {
      return res.status(400).json({
        error: "Vui lòng nhập câu hỏi tối đa 1000 ký tự."
      });
    }

    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "Chưa cấu hình OPENAI_API_KEY trên Render."
      });
    }

    const response = await fetch(
      {
        "https://api.openai.com/v1/responses",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4o-mini",
          instructions:
            "Bạn là thầy bói vui tính của Tiệm Bói Huyền Bí. " +
            "Hãy trả lời hoàn toàn bằng tiếng Việt, tự nhiên, " +
            "ấm áp, huyền bí và dễ hiểu. Trả lời khoảng 3 đến 6 câu. " +
            "Nội dung chỉ mang tính giải trí, không khẳng định " +
            "chắc chắn tương lai và không thay thế lời khuyên chuyên môn.",
          input:
            "Tên khách: " + name +
            "\nCâu hỏi: " + question
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("AI ERROR:", data);
      return res.status(502).json({
        error: "AI đang bận, vui lòng thử lại."
      });
    }

    const answer = (data.output || [])
      .flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text)
      .join("\n");

    return res.json({
      answer: answer || "Thầy chưa tìm được lời giải. Con hãy hỏi lại nhé!"
    });

  } catch (error) {
    console.error("SERVER ERROR:", error);

    return res.status(500).json({
      error: "Máy chủ gặp sự cố."
    });
  }
});

// Khởi động máy chủ Render
const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log("🔮 TIỆM BÓI HUYỀN BÍ ĐÃ KHỞI ĐỘNG!");
  console.log("Port:", PORT);
});
