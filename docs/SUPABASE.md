# Sette opp nettspill (Supabase)

Spillet virker uten server: AI-slott, Prøveborgen og slottene til andre spillere på samme enhet.
For å raide venners slott på andre enheter trengs et Supabase-prosjekt. Gratisnivået holder
godt for en familie og en vennegjeng.

Du trenger: en Supabase-konto, Node 20+, og [Supabase CLI](https://supabase.com/docs/guides/cli)
(`npm i -g supabase` eller `brew install supabase/tap/supabase`).

## 1. Lag prosjektet

1. Gå til <https://supabase.com/dashboard> og velg **New project**. Velg region **Stockholm (eu-north-1)**.
2. Under **Authentication → Sign In / Providers**:
   - Slå på **Allow anonymous sign-ins**. Barna spiller uten e-post.
   - La **Email** være på, slik at en voksen kan knytte kontoen til en e-post senere.
3. Under **Project Settings → API** finner du disse verdiene. Du trenger dem senere:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public key**
   - **Project ref** (delen `xxxx` i adressen)

## 2. Database og serverfunksjoner

Kjør dette fra rotmappen i kodelageret:

```bash
npm install
npm run build:server            # bygger spillkjernen til supabase/functions/_shared/game.js
supabase login
supabase link --project-ref xxxx
supabase db push                # lager tabeller, regler (RLS) og funksjoner
supabase functions deploy start-raid
supabase functions deploy finish-raid
supabase functions deploy economy
supabase functions deploy town
```

Serverfunksjonene får `SUPABASE_URL` og `SUPABASE_SERVICE_ROLE_KEY` automatisk fra Supabase.
Den hemmelige service-nøkkelen skal aldri inn i spillet eller i kodelageret.

Hver gang spillreglene i `src/core` endres, kjører du `npm run build:server` og deployer
funksjonene på nytt. Gjør du ikke det, får serveren et annet resultat enn appen.

## 3. Koble spillet til

Velg én av disse måtene:

- **I spillet:** gå til **Venner** og lim inn prosjektadressen og anon-nøkkelen. Alle i
  familien og vennegjengen bruker de samme to verdiene. Anon-nøkkelen er offentlig og trygg å
  dele, fordi reglene i databasen bestemmer hva hver konto får gjøre.
- **Bygget inn:** lag filen `.env.local` med innholdet nedenfor, og kjør `npm run build:single`.
  Da kobler spillet seg til av seg selv.

  ```
  VITE_SUPABASE_URL=https://xxxx.supabase.co
  VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
  ```

## 4. Spill med venner

1. Hver spiller har en **vennekode** på seks tegn under **Venner**.
2. Den ene legger inn den andres kode. Da er dere venner begge veier.
3. Når en venn har **validert** slottet sitt (klart det selv i byggeren), dukker det opp under
   **Raid** på hjemskjermen.
4. Etter et raid ser eieren det i **Raidloggen** og kan reagere med emoji og ferdige fraser.
   Det finnes ingen fritekst, så chatten er trygg for barn.

## Hvordan juksing stoppes

- Klienten ber `start-raid` om et raid. Serveren velger frø og tar et øyeblikksbilde av slottet.
- Etterpå sender klienten alle tastetrykk (komprimert) til `finish-raid`. Serveren spiller raidet
  av igjen med den samme deterministiske simuleringen. Bare serverens resultat teller.
- Et raid som leveres fortere enn det tar å spille, blir avvist.
- Gull, kroner, hjertenivå, opplåsinger og validering kan bare skrives av serverfunksjonene.
  Kolonnetillatelsene i databasen sperrer for alt annet. Serveren bruker sitt eget hjertenivå og
  sine egne opplåsinger når den sjekker et slott.
- Fremgang fra spill uten nett blir tatt med én gang, når spilleren kobler seg til første gang.
  Det er begrenset til 5000 gull og hjertenivå 3.
- Hver spiller kan raide det samme slottet høyst 3 ganger per 8 timer.

## Teste databasereglene lokalt

`supabase/tests/run.sh` kjører migreringene og RLS-testene mot en vanlig Postgres. Supabase
trengs ikke for dette:

```bash
PGHOST=localhost PGUSER=postgres supabase/tests/run.sh   # skriver «RLS OK»
```
