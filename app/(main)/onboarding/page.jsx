import { getUserOnboardingStatus } from "@/actions/user";
import { industries } from "@/data/industries";
import { redirect } from "next/navigation";
import OnboardingForm from "./_components/onboarding-form";

const OnboardingPage = async () => {
  try {
    const { isOnboarded } = await getUserOnboardingStatus();

    // ✅ Only redirect if user is truly onboarded
    if (isOnboarded) {
      redirect("/dashboard");
    }
  } catch (error) {
    // 🩵 Do nothing – new users may not exist yet in DB
    console.warn("Skipping onboarding redirect:", error.message);
  }

  return (
    <main>
      <OnboardingForm industries={industries} />
    </main>
  );
};

export default OnboardingPage;
