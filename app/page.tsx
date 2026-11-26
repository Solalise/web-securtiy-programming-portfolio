import FeaturedExperiences from "@/components/FeaturedExperiences";
import SelectedProjects from "@/components/SelectedProjects";
import HeroSection from "@/components/HeroSection";
import { getVerifiedAdmin } from "@/lib/require-admin";
import { HomeIntroduction, HomeSkills, HomeContact } from "@/components/HomeOverview";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getVerifiedAdmin();
  const isAdmin = session?.user.role === "admin";
  return (
    <>
      <HeroSection isAdmin={isAdmin} />
      <div className="home-sections"><HomeIntroduction /><SelectedProjects /><FeaturedExperiences /><HomeSkills /><HomeContact /></div>
    </>
  );
}
