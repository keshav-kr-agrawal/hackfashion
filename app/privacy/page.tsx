import type { Metadata } from "next";
import { Footer, Header } from "@/components/chrome";
import { RETENTION_DAYS } from "@/lib/consent";
import { currentOrganizer } from "@/lib/auth";

export const metadata: Metadata = { title: "Privacy" };

const PARTS: [string, string[]][] = [
  ["What we take", [
    "From each person in a group: one photo, and a record that they agreed, with the exact words, the time, their IP address and browser.",
    "If they choose to give it: a yes or no about their own previews, with a short note.",
    "From the organizer: an email, a name, and whatever they type about the group, such as names, sizes and phone numbers.",
  ]],
  ["Where the photo goes", [
    "The phone shrinks the photo and leaves out camera details such as location. Our server strips them again.",
    "When the organizer makes previews, the photo is sent to Clothsy AI, a virtual try-on service. Clothsy AI says it deletes uploaded photos within 35 days. We can't delete that copy sooner.",
    "For the group picture, our own server cuts each person out of their preview. It also compares the colours with the garment's, to notice a preview that came out wrong. Nothing is sent anywhere for either.",
  ]],
  ["Who can see it", [
    "Only the organizer can see the photo.",
    "The organizer can see the previews, and so can anyone they send the board link to. The shop sees only the previews on its order.",
    "The organizer can save a picture of everyone together and send it on. We can't delete copies that have been saved or forwarded.",
    "Only the organizer sees what someone said about their own previews. If the organizer picks different designs for different people, the others can see who wears what, but not why.",
  ]],
  ["How long it stays", [
    `Photos and previews are deleted after ${RETENTION_DAYS} days. People can delete theirs sooner with the link they were sent, and organizers can remove a person at any time.`,
    "Order sheets keep the names and sizes. The record of consent is kept after everything else is gone.",
  ]],
  ["Adults only", ["Everyone in a group must be 18 or older. Don't add photos of children."]],
];

export default async function Privacy() {
  return (
    <>
      <Header me={await currentOrganizer()} />
      <main className="page max-w-2xl pt-8">
        <h1>What happens to your photo</h1>
        {PARTS.map(([title, lines]) => (
          <section key={title} className="mt-7">
            <h2>{title}</h2>
            {lines.map((l) => <p key={l} className="mt-2">{l}</p>)}
          </section>
        ))}
      </main>
      <Footer />
    </>
  );
}
