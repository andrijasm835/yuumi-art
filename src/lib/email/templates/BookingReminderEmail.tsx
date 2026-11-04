import type { BookingRecord } from "@/lib/booking/types";
import { BookingDetails } from "@/lib/email/templates/BookingDetails";
import { BookingEmailLayout } from "@/lib/email/templates/BookingEmailLayout";
import { emailStyles } from "@/lib/email/templates/styles";

export function BookingReminderEmail({ booking, confirmUrl, cancelUrl }: {
  booking: BookingRecord; confirmUrl: string; cancelUrl: string;
}) {
  return <BookingEmailLayout eyebrow="Yuumi Art · Podsetnik" title="Da li dolaziš na zakazani termin?">
    <p style={emailStyles.text}>Tvoj termin se približava. Molimo te potvrdi dolazak ili otkaži termin kako bi vreme bilo dostupno drugim klijentima.</p>
    <BookingDetails booking={booking} />
    <p><a href={confirmUrl} style={emailStyles.button}>Potvrdi termin</a></p>
    <p><a href={cancelUrl} style={{ ...emailStyles.button, backgroundColor: "#fffaf4", color: "#6f1d2a", border: "1px solid #6f1d2a" }}>Otkaži termin</a></p>
    <p style={emailStyles.text}>Izbor ćeš završiti na stranici koja se otvori. Linkovi važe do početka termina.</p>
  </BookingEmailLayout>;
}

export function BookingAutomationAdminEmail({ booking, adminUrl, response, customerReminderSent }: {
  booking: BookingRecord; adminUrl: string; response?: "confirmed" | "cancelled"; customerReminderSent?: boolean;
}) {
  return <BookingEmailLayout eyebrow="Yuumi Art · Termini" title={response === "confirmed" ? "Klijent je potvrdio dolazak" : response === "cancelled" ? "Klijent je otkazao termin" : "Proveri predstojeći termin"}>
    <p style={emailStyles.text}>{response === "cancelled" ? "Termin je automatski otkazan i vreme je ponovo slobodno." : response === "confirmed" ? "Termin je automatski potvrđen. Klijent je potvrdio dolazak." : !booking.email ? "Klijent nema upisanu email adresu. Kontaktiraj ga i proveri termin u adminu." : customerReminderSent ? "Klijentu je poslat podsetnik za potvrdu ili otkazivanje. Otvori admin i proveri termin." : "Slanje podsetnika klijentu nije uspelo. Sistem će pokušati ponovo. Otvori admin i proveri termin."}</p>
    <BookingDetails booking={booking} includeCustomer />
    <a href={adminUrl} style={emailStyles.button}>Otvori admin</a>
  </BookingEmailLayout>;
}
