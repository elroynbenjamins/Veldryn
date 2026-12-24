import type {Language} from './languages';
import {fillGap,interpolateTranslation} from './translator';

// Fixed authored commerce presentation only. Prices, product IDs and entitlement state stay unchanged.
export const germanCommerceRows:Readonly<Record<string,string>>={
  "This product is not currently available from the App Store.": "Dieses Produkt ist derzeit nicht im App Store verfügbar.",
  "Payment and final price are confirmed in the App Store. Purchases are verified against your signed-in VELDRYN account.": "Zahlung und endgültiger Preis werden im App Store bestätigt. Käufe werden für dein angemeldetes VELDRYN-Konto geprüft.",
  "YOUR ACCOUNT BENEFITS": "DEINE KONTOVORTEILE",
  "Secure your account to buy": "Sichere dein Konto für Käufe",
  "Checking verified ownership…": "Käufe werden geprüft…",
  "Your active and permanent upgrades": "Deine aktiven und dauerhaften Vorteile",
  "Your adventure starts here": "Hier beginnt dein Abenteuer",
  "Permanent Upgrades": "Dauerhafte Vorteile",
  "One-time purchases · VIP and VIP+ stack": "Einmalkäufe · VIP und VIP+ sind kombinierbar",
  "Monthly Supporter": "Monatlicher Supporter",
  "Supporter": "Supporter",
  "Additional benefits while active · Stacks with permanent upgrades": "Zusätzliche Vorteile bei aktivem Abo · Mit dauerhaften Vorteilen kombinierbar",
  "Choose your plan": "Wähle deinen Tarif",
  "MONTHLY SUBSCRIPTION": "MONATSABO",
  "SUBSCRIPTION": "ABO",
  "1 Month": "1 Monat",
  "3 Months": "3 Monate",
  "6 Months": "6 Monate",
  "Save ~17%": "Spare ~17 %",
  "Save ~33%": "Spare ~33 %",
  "Best value": "Bester Preis",
  "ONE-TIME UPGRADE": "EINMALKAUF",
  "Included benefits": "Enthaltene Vorteile",
  "{count} benefits": "{count} Vorteile",
  "Supporter benefits are currently active.": "Deine Supporter-Vorteile sind aktiv.",
  "This purchase is permanently owned by your account.": "Dieser Kauf gehört dauerhaft zu deinem Konto.",
  "Payment and final price are confirmed in Google Play. Purchases are verified against your signed-in VELDRYN account.": "Zahlung und endgültiger Preis werden in Google Play bestätigt. Käufe werden für dein angemeldetes VELDRYN-Konto geprüft.",
  "Secure your account or sign in before purchasing.": "Sichere dein Konto oder melde dich vor dem Kauf an.",
  "Ownership must be checked before checkout.": "Vor dem Kauf muss dein Besitz geprüft werden.",
  "This product is not currently available from Google Play.": "Dieses Produkt ist derzeit nicht bei Google Play verfügbar.",
  "Checkout is unavailable while purchases are being checked.": "Während der Kaufprüfung sind keine neuen Käufe möglich.",
  "View {name} benefits": "{name}-Vorteile ansehen",
  "Opens membership details and purchase availability": "Zeigt Mitgliedschaftsdetails und Kaufverfügbarkeit",
  "MONTHLY SUPPORTER": "MONATSABO",
  "SUPPORTER": "SUPPORTER",
  "PERMANENT UPGRADE": "DAUERHAFT",
  "CHECKING": "PRÜFUNG",
  "ACTIVE": "AKTIV",
  "OWNED": "IM BESITZ",
  "MONTHLY": "MONATLICH",
  "ONE-TIME": "EINMALIG",
  "View details": "Details ansehen",
  "+1 active Forge slot": "+1 aktiver Schmiedeplatz",
  "Animated name styles": "Animierte Namensstile",
  "+30 bank slots": "+30 Bankplätze",
  "+10% Crafting speed": "+10 % Herstelltempo",
  "+10 inventory slots": "+10 Inventarplätze",
  "+5% Gathering speed": "+5 % Sammeltempo",
  // Saved loadouts stopped being a VIP perk in 2.0.2, so the shipped product copy
  // no longer lists one and these keys follow it. A stale key silently falls back
  // to English, which is how this went unnoticed.
  "Permanent benefits: +2h AFK, +10 Inventory, +20 Bank, +5% Gathering speed and +5% Combat XP.": "Dauerhafte Vorteile: +2 Std. AFK, +10 Inventarplätze, +20 Bankplätze, +5 % Sammeltempo und +5 % Kampf-EP.",
  "Permanent benefits: +2h AFK, +10 Inventory, +30 Bank, +1 waiting activity slot, +1 active Forge slot, +5% drop chance, +10% Crafting speed and solid RGB name colors, plus 2× Dungeon Combat Replay Speed. Stacks with VIP.": "Dauerhafte Vorteile: +2 Std. AFK, +10 Inventarplätze, +30 Bankplätze, +1 Warteplatz für Aktivitäten, +1 aktiver Schmiedeplatz, +5 % Beutechance, +10 % Herstelltempo, einfarbige RGB-Namensfarben und 2× Wiedergabegeschwindigkeit im Dungeonkampf. Mit VIP kombinierbar.",
  "Stacks with VIP/VIP+: +2h AFK, +1 active Forge slot and advanced gradient/animated name styles while active.": "Mit VIP/VIP+ kombinierbar: +2 Std. AFK, +1 aktiver Schmiedeplatz und erweiterte Namensstile mit Farbverläufen oder Animationen während des aktiven Abos."
};
function commerceDisplayTextBase(language:Language,source:string,params:Record<string,string|number>={}):string{
 const copy=language==='de'&&Object.prototype.hasOwnProperty.call(germanCommerceRows,source)?germanCommerceRows[source]:source;
 return interpolateTranslation(copy,params);
}
export function commerceDisplayText(language:Language,source:string,params:Record<string,string|number>={}):string{return fillGap(language,source,commerceDisplayTextBase(language,source,params),params);}
