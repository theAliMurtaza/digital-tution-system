import { PublicNav, PublicFooter } from "@/components/public-nav";
import { TutorDirectory } from "@/components/marketplace";
export default function Tutors() {
  return (
    <>
      <PublicNav />
      <main
        id="main"
        className="container"
        style={{ paddingTop: 40, paddingBottom: 60 }}
      >
        <div className="page-heading">
          <div>
            <h1>Meet your next tutor</h1>
            <p>Find experienced educators in Lahore and Islamabad.</p>
          </div>
        </div>
        <TutorDirectory />
      </main>
      <PublicFooter />
    </>
  );
}
