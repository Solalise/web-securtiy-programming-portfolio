import FeaturedExperiences from "@/components/FeaturedExperiences";
import SelectedProjects from "@/components/SelectedProjects";
import HeroSection from "@/components/HeroSection";
import { auth } from "@/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await auth();
  const isAdmin = session?.user.role === "admin";
  return (
    <>
      <HeroSection isAdmin={isAdmin} />
      <SelectedProjects />
      <FeaturedExperiences />
    </>
  );
}
