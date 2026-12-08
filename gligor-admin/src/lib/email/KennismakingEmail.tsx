/**
 * Opgemaakte mail rond de kennismaking (React Email), in dezelfde stijl als de
 * verjaardagsmail: wit kaartje, DM Sans, groen accent. De tekst komt uit
 * src/lib/content/kennismaking.ts.
 */
import { Body, Container, Head, Html, Img, Link, Preview, Section, Text } from "@react-email/components";
import { render } from "@react-email/render";
import type { MailContent } from "../domain/kennismaking";

const COLORS = {
  navy: "#0a0a0b",
  accent: "#12a35f",
  ink: "#3a3d40",
  muted: "#6b7072",
  mist: "#f6f7f6",
  line: "#e6e8e7",
};
const LOGO_URL = "https://gligor.ai/icon-192.png";
const FONT = "'DM Sans', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";
const P = { margin: "0 0 14px", fontSize: 15, lineHeight: "24px", color: COLORS.ink };
/** Rustige knop met een dunne rand; werkt ook in Outlook (gewone link met padding). */
const BUTTON = {
  display: "inline-block",
  padding: "8px 14px",
  border: `1px solid ${COLORS.line}`,
  borderRadius: 8,
  fontSize: 14,
  fontWeight: 600,
  color: COLORS.navy,
  textDecoration: "none",
};

export function KennismakingEmail({ mail }: { mail: MailContent }) {
  return (
    <Html lang="nl">
      <Head />
      <Preview>{mail.paragraphs[0] ?? mail.subject}</Preview>
      <Body style={{ backgroundColor: COLORS.mist, margin: 0, padding: "24px 0", fontFamily: FONT }}>
        <Container style={{ maxWidth: 560, margin: "0 auto", backgroundColor: "#ffffff", borderRadius: 16, border: `1px solid ${COLORS.line}` }}>
          <Section style={{ padding: "28px 32px 8px" }}>
            <Text style={P}>{mail.greeting}</Text>
            {mail.paragraphs.map((p, i) => (
              <Text key={i} style={P}>
                {p}
              </Text>
            ))}
            {mail.questions.length > 0 && (
              <table role="presentation" cellPadding={0} cellSpacing={0} style={{ margin: "4px 0 18px", width: "100%" }}>
                <tbody>
                  {mail.questions.map((q, i) => (
                    <tr key={i}>
                      <td style={{ width: 28, verticalAlign: "top", paddingBottom: 12, fontSize: 15, lineHeight: "24px", fontWeight: 700, color: COLORS.accent }}>
                        {i + 1}.
                      </td>
                      <td style={{ verticalAlign: "top", paddingBottom: 12, fontSize: 15, lineHeight: "24px", color: COLORS.ink }}>{q}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <Text style={{ ...P, margin: "0 0 2px" }}>{mail.closing}</Text>
            <Text style={{ ...P, fontWeight: 700, color: COLORS.navy }}>{mail.signature}</Text>
          </Section>
          {mail.manage && (
            <Section style={{ padding: "0 32px 20px" }}>
              <Text style={{ margin: "0 0 10px", fontSize: 14, lineHeight: "21px", color: COLORS.muted }}>{mail.manage.text}</Text>
              <table role="presentation" cellPadding={0} cellSpacing={0}>
                <tbody>
                  <tr>
                    <td style={{ paddingRight: 8 }}>
                      <Link href={mail.manage.reschedule.url} style={BUTTON}>
                        {mail.manage.reschedule.label}
                      </Link>
                    </td>
                    <td>
                      <Link href={mail.manage.cancel.url} style={BUTTON}>
                        {mail.manage.cancel.label}
                      </Link>
                    </td>
                  </tr>
                </tbody>
              </table>
            </Section>
          )}
          <Section style={{ padding: "4px 32px 24px", borderTop: `1px solid ${COLORS.line}` }}>
            <table role="presentation" cellPadding={0} cellSpacing={0} style={{ marginTop: 16 }}>
              <tbody>
                <tr>
                  <td style={{ paddingRight: 12, verticalAlign: "middle" }}>
                    <Img src={LOGO_URL} width={32} height={32} alt="Gligor.ai" style={{ borderRadius: 8 }} />
                  </td>
                  <td style={{ verticalAlign: "middle", fontSize: 13, lineHeight: "18px", color: COLORS.muted }}>
                    Gligor.ai · AI-hulp voor kleine bedrijven
                    <br />
                    Antwoorden kan gewoon op deze mail.
                  </td>
                </tr>
              </tbody>
            </table>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export async function renderKennismakingEmail(mail: MailContent): Promise<string> {
  return render(<KennismakingEmail mail={mail} />);
}
