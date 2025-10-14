"use server";

import { db } from "@/lib/prisma";
import { auth, currentUser } from "@clerk/nextjs/server";
import { generateAIInsights } from "./dashboard";

export async function updateUser(data) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  // 🔹 Find or create the user first
  let user = await db.user.findUnique({
    where: { clerkUserId: userId },
  });

  if (!user) {
    const clerkData = await currentUser();

    user = await db.user.create({
      data: {
        clerkUserId: userId,
        email:
          clerkData?.emailAddresses?.[0]?.emailAddress ||
          "unknown@example.com",
        name: clerkData?.fullName || "New User",
        imageUrl: clerkData?.imageUrl || "",
      },
    });
  }

  try {
    const result = await db.$transaction(
      async (tx) => {
        // 🔹 Check if industry insight exists
        let industryInsight = await tx.industryInsight.findUnique({
          where: { industry: data.industry },
        });

        // 🔹 If not, generate it using AI
        if (!industryInsight) {
          const insights = await generateAIInsights(data.industry);

          industryInsight = await tx.industryInsight.create({
            data: {
              industry: data.industry,
              ...insights,
              nextUpdate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            },
          });
        }

        // 🔹 Update the user profile
        const updatedUser = await tx.user.update({
          where: { id: user.id },
          data: {
            industry: data.industry,
            experience: data.experience,
            bio: data.bio,
            skills: data.skills,
          },
        });

        return { updatedUser, industryInsight };
      },
      { timeout: 30000 }
    );

    return { success: true, ...result };
  } catch (error) {
    console.error("Error updating user and industry:", error);
    throw new Error("Failed to update the profile " + (error.message || error));
  }
}

export async function getUserOnboardingStatus() {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  // 🔹 Try to find user
  let user = await db.user.findUnique({
    where: { clerkUserId: userId },
  });

  // 🔹 If user doesn’t exist, auto-create it
  if (!user) {
    const clerkData = await currentUser();

    user = await db.user.create({
      data: {
        clerkUserId: userId,
        email:
          clerkData?.emailAddresses?.[0]?.emailAddress ||
          "unknown@example.com",
        name: clerkData?.fullName || "New User",
        imageUrl: clerkData?.imageUrl || "",
      },
    });
  }

  // ✅ Return onboarding status
  return {
    isOnboarded: !!user?.industry,
  };
}
