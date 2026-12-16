import Link from "next/link";
import { asAdmin } from "@/lib/auth";
import { Field, PageHeader, Tile } from "@/components/ui";
import { ActionForm, Submit } from "@/components/forms";
import { sendNewsletterAction } from "@/app/actions";
import { newsletterRecipients } from "@/lib/services/newsletter";
import { mailingListStats } from "@/lib/services/whitepaper";

export const metadata = { title: "Nieuwsbrief" };

export default async function NieuwsbriefPage() {
  const { n, stats } = await asAdmin(async (q) => ({
    n: (await newsletterRecipients(q)).length,
    stats: await mailingListStats(q),
  }));
  return (
    <>
      <PageHeader
        title="Nieuwsbrief"
        subtitle={`Gaat naar ${n} adressen: actieve klanten en iedereen die zich via de whitepaper aanmeldde (${stats.consent}). Met afmeldlink; bij klanten komt hij in het logboek. ${stats.unsubscribed} afgemeld.`}
        actions={
          <Link href="/templates" className="btn btn-ghost">
            Terug
          </Link>
        }
      />
      <Tile>
        <ActionForm action={sendNewsletterAction} className="space-y-3">
          <Field label="Onderwerp">
            <input name="subject" required placeholder="Nieuw in AI deze maand" />
          </Field>
          <Field label="Tekst" hint="Je kunt {{voornaam}} en {{bedrijf}} gebruiken. De afmeldlink komt er vanzelf onder.">
            <textarea
              name="body"
              rows={16}
              required
              defaultValue={"Hoi {{voornaam}},\n\nDeze maand drie dingen die jou tijd kunnen besparen:\n\n1. \n2. \n3. \n\nVragen? Antwoord gewoon op deze mail.\n\nGroet,\nGligor"}
            />
          </Field>
          <label className="flex items-center gap-2 text-[13px] text-fg">
            <input type="checkbox" name="confirm" value="ja" /> Ja, verstuur naar alle {n} adressen
          </label>
          <Submit className="btn btn-primary" pendingLabel="Versturen…">
            Nieuwsbrief versturen
          </Submit>
        </ActionForm>
      </Tile>
    </>
  );
}
