
const express = require("express");
const path = require("path");

const app = express();
app.use(express.json({ limit: "20kb" }));

app.use(express.static(__dirname));

app.post("/api/fortune", async (req, res) => {
  try {
    const { name, question } = req.body || {};

    if (!question || typeof question !== "string" || question.length > 1000) {
      return res.status(400).json({
        error: "Vui lòng nhập câu hỏi tối đa 1000 ký tự."
      });
    }

    if (!process.env.OPENAI_API_KEY) {
      return res.status(500).json({
        error: "Máy chủ chưa được cài khóa API."
      });
    }

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        instructions:
          "Bạn là thầy bói vui tính tại Tiệm Bói Huyền Bí. " +
          "Trả lời bằng tiếng Việt tự nhiên, ấm áp, dễ hiểu. " +
          "Lắng nghe câu hỏi và đưa ra lời khuyên hữu ích. " +
          "Nội dung bói toán chỉ mang tính giải trí, không khẳng định " +
          "chắc chắn tương lai, không đưa ra chẩn đoán y tế hay lời khuyên " +
          "đầu tư chắc chắn. Trả lời khoảng 3 đến 6 câu.",
        input: `Tên khách: ${String(name || "Quý khách").slice(0, 60)}\nCâu hỏi: ${question}`
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("OpenAI API error:", data);
      return res.status(502).json({
        error: "AI chưa trả lời được. Hãy thử lại sau."
      });
    }

    const answer = (data.output || [])
      .flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text)
      .join("\n");

    res.json({ answer: answer || "Thầy bói chưa tìm được lời giải. Bạn thử hỏi lại nhé!" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Máy chủ đang gặp sự cố." });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Tiem Boi Huyen Bi running on port ${PORT}`);
});
