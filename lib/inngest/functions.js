import { GoogleGenerativeAI } from "@google/generative-ai";
import { db } from "../prisma";
import { inngest } from "./client";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({
  model: "gemini-2.5-flash",
});

export const generateIndustryInsights = inngest.createFunction(
  { name: "Generate Industry Insights" },
  { cron: "0 0 * * 0" },
  async ({ step }) => {
    try {
      console.log("🧠 [Inngest] Starting weekly industry insights generation...");

      const industries = await step.run("Fetch industries", async () => {
        return await db.industryInsight.findMany({
          select: { industry: true },
        });
      });

      if (!industries.length) {
        console.warn("⚠️ No industries found in database!");
        return;
      }

      for (const { industry } of industries) {
        console.log(`📊 Generating insights for industry: ${industry}`);

        const prompt = `
          Analyze the current state of the ${industry} industry and provide insights in ONLY the following JSON format:
          {
            "salaryRanges": [
              { "role": "string", "min": number, "max": number, "median": number, "location": "string" }
            ],
            "growthRate": number,
            "demandLevel": "HIGH" | "MEDIUM" | "LOW",
            "topSkills": ["skill1", "skill2"],
            "marketOutlook": "POSITIVE" | "NEUTRAL" | "NEGATIVE",
            "keyTrends": ["trend1", "trend2"],
            "recommendedSkills": ["skill1", "skill2"]
          }

          IMPORTANT: Return ONLY JSON — no extra text or markdown.
        `;

        const res = await step.ai.wrap("gemini", async (p) => {
          return await model.generateContent(p);
        }, prompt);

        const text =
          res?.response?.candidates?.[0]?.content?.parts?.[0]?.text || "";

        console.log("🧩 Gemini raw output:", text.slice(0, 200));

        const cleanedText = text.replace(/```(?:json)?\n?/g, "").trim();

        let insights;
        try {
          insights = JSON.parse(cleanedText);
        } catch (parseErr) {
          console.error("❌ JSON parse error:", parseErr);
          console.log("Raw text that failed to parse:", cleanedText);
          continue;
        }

        await step.run(`Update ${industry} insights`, async () => {
          return await db.industryInsight.update({
            where: { industry },
            data: {
              ...insights,
              lastUpdated: new Date(),
              nextUpdate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            },
          });
        });

        console.log(`✅ Updated insights for ${industry}`);
      }

      console.log("🎉 [Inngest] All industry updates completed successfully.");
    } catch (err) {
      console.error("🚨 Error in generateIndustryInsights:", err);
      throw err;
    }
  }
);

