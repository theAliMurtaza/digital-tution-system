import { PublicNav, PublicFooter } from "@/components/public-nav";
import { ListingDetail } from "@/components/marketplace";
export default async function Opportunity({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <>
      <PublicNav />
      <main
        id="main"
        className="container"
        style={{ paddingTop: 30, paddingBottom: 60 }}
      >
        <ListingDetail id={id} />
      </main>
      <PublicFooter />
    </>
  );
}
