import { PublicNav, PublicFooter } from "@/components/public-nav";
import { Marketplace } from "@/components/marketplace";
export default function Opportunities() {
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
            <span className="eyebrow">FIND YOUR NEXT CONNECTION</span>
            <h1 style={{ marginTop: 12 }}>Explore tuition opportunities</h1>
            <p>
              Put your knowledge to work. Find a teaching opportunity that fits.
            </p>
          </div>
        </div>
        <Marketplace />
      </main>
      <PublicFooter />
    </>
  );
}
