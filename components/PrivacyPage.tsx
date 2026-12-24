import React from 'react';
import { OWNER } from '../legal';

// What the app does with people's data, and the licences of what it is made of. Every line here must
// stay true to the code: whatever changes in sync/, in the `localStorage` keys or in the Firebase
// project (region, sign-in, what is kept) is to be said here too.

const licence = (file: string) => `${import.meta.env.BASE_URL}licenze/${file}`;

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="flex flex-col gap-2">
    <h2 className="font-display text-xl font-bold text-white">{title}</h2>
    {children}
  </section>
);

const List: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ul className="flex list-disc flex-col gap-1.5 pl-5">{children}</ul>
);

const Out: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="text-white underline">{children}</a>
);

export const PrivacyPage: React.FC = () => (
  <main className="mx-auto max-w-[640px] px-4 py-6 font-sans text-felt-text">
    <h1 className="mb-1 font-display text-3xl font-bold text-white">Privacy e licenze</h1>
    {/* An installed app may open the page in its own window, with no tab to close and no browser bar */}
    {history.length > 1 ? (
      <button type="button" onClick={() => history.back()} className="mb-3 min-h-[44px] pr-4 text-sm underline">Indietro</button>
    ) : (
      <p className="mb-5 text-sm">Per tornare alla partita chiudi questa scheda.</p>
    )}

    <div className="flex flex-col gap-7 rounded-2xl bg-felt-deep p-5 leading-relaxed shadow-2xl">
      <Section title="In breve">
        <List>
          <li>Se non condividi la partita, nomi, importi e saldi restano sul tuo telefono.</li>
          <li>Se la condividi, passano da Google Firebase e li vede chiunque abbia il link.</li>
          <li>Non ci sono pubblicità, statistiche di utilizzo o profilazione.</li>
          <li>Non serve il tuo nome vero: va bene un soprannome.</li>
        </List>
      </Section>

      <Section title="Solo un gioco">
        <p>
          Questa app è un passatempo tra amici. Non è un sito di gioco d'azzardo né un servizio di gioco a distanza: usarla è
          gratis e non fa vincere nulla.
        </p>
        <List>
          <li>L'app non raccoglie, non custodisce e non paga denaro: non ci sono depositi, pagamenti, crediti da comprare o premi.</li>
          <li>Gli importi e i saldi sono solo numeri per tenere il conto, come su un foglio di carta.</li>
          <li>Chi l'ha fatta non ci guadagna: non ci sono pubblicità né commissioni.</li>
        </List>
        <p>
          Quello che i giocatori decidono tra loro fuori dall'app riguarda solo loro. Non usarla per giocare d'azzardo in
          locali, circoli o altri luoghi aperti al pubblico: la legge lo vieta.
        </p>
      </Section>

      <Section title="Chi risponde dei dati">
        <p>Il titolare del trattamento è {OWNER.name}.</p>
        {OWNER.email ? (
          <p>
            Per qualsiasi richiesta scrivi a{' '}
            <a href={`mailto:${OWNER.email}`} className="text-white underline">{OWNER.email}</a>.
          </p>
        ) : (
          <p role="alert" className="font-semibold text-gold">
            Da completare prima di pubblicare: indirizzo email del titolare.
          </p>
        )}
      </Section>

      <Section title="Quando apri l'app">
        <p>
          Il sito è ospitato da GitHub Pages. GitHub riceve l'indirizzo IP di chi lo visita e lo conserva per motivi di
          sicurezza, come spiega nella sua{' '}
          <Out href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">informativa</Out>.
        </p>
      </Section>

      <Section title="Quando condividi una partita o apri il link di una partita">
        <p>I telefoni si collegano a Google Firebase, che riceve:</p>
        <List>
          <li>i nomi dei giocatori, i saldi, il piatto e le ultime mani;</li>
          <li>le puntate proposte, le mosse e, se si gioca con le carte dell'app, le carte;</li>
          <li>quale telefono è di quale giocatore, e quali telefoni sono collegati;</li>
          <li>un codice casuale che distingue il telefono, senza nome, email o password;</li>
          <li>l'indirizzo IP e il tipo di browser.</li>
        </List>
        <p>
          Chiunque abbia il link vede i nomi, i saldi e le ultime mani: mandalo solo a chi gioca. Le carte coperte arrivano
          solo al telefono del loro giocatore.
        </p>
      </Section>

      <Section title="Perché, e su quale base">
        <List>
          <li>
            Per mostrare la partita sugli altri telefoni, cioè il servizio chiesto da chi la condivide o apre il link (art.
            6.1.b del GDPR).
          </li>
          <li>
            Per i nomi di chi è al tavolo ma non usa l'app, e per proteggere il servizio dagli abusi: legittimo interesse
            (art. 6.1.f).
          </li>
        </List>
        <p>
          Condividere è facoltativo: senza, l'app funziona lo stesso su un telefono solo. Nessuna decisione che ti riguarda
          è presa in modo automatico.
        </p>
      </Section>

      <Section title="Per quanto tempo">
        <List>
          <li>La partita condivisa si cancella con «Smetti di condividere», con «Esci» o iniziando una nuova partita.</li>
          <li>
            Se chi la condivide chiude l'app senza farlo, resta online finché non torna a chiuderla o non la cancella il
            titolare. Puoi chiederlo tu, indicando il link della partita.
          </li>
          <li>
            Il codice casuale del telefono resta in Firebase finché il titolare non lo cancella; dopo la cancellazione
            Google lo toglie anche dalle sue copie entro 180 giorni.
          </li>
          <li>Firebase conserva gli indirizzi IP da qualche giorno a qualche settimana.</li>
        </List>
      </Section>

      <Section title="Chi li riceve e dove">
        <p>
          Google tratta i dati per conto del titolare. La partita è conservata nell'Unione europea (Belgio); il codice
          casuale, l'indirizzo IP e il tipo di browser usati per il collegamento sono trattati negli Stati Uniti, dove Google
          aderisce al Data Privacy Framework. I dettagli sono in{' '}
          <Out href="https://firebase.google.com/support/privacy?hl=it">Privacy e sicurezza in Firebase</Out>. I dati non sono
          venduti né dati ad altri.
        </p>
      </Section>

      <Section title="I tuoi diritti">
        <p>
          Puoi chiedere al titolare di vedere i tuoi dati, correggerli, cancellarli, riceverne una copia, limitarne l'uso o
          opporti. Se pensi che non siano trattati bene puoi rivolgerti al{' '}
          <Out href="https://www.garanteprivacy.it">Garante per la protezione dei dati personali</Out>.
        </p>
      </Section>

      <Section title="Cookie e memoria del telefono">
        <p>
          L'app non usa cookie. Salva nella memoria del browser solo quello che le serve per funzionare, perciò non ti chiede
          un consenso:
        </p>
        <List>
          <li>la partita in corso, finché non premi «Esci» o ne inizi un'altra;</li>
          <li>le impostazioni: suoni, animazioni, luce, mazzo e le scelte dell'ultima partita;</li>
          <li>quale partita stai condividendo e quale giocatore sei;</li>
          <li>il codice casuale e i dati di collegamento di Firebase, solo se hai condiviso una partita o aperto un link;</li>
          <li>una copia dell'app, per aprirla anche senza rete.</li>
        </List>
        <p>Per togliere tutto cancella i dati di questo sito dalle impostazioni del browser.</p>
      </Section>

      <Section title="Licenze">
        <p>
          L'app usa software e caratteri di altri autori, tra cui React, Zustand, Lucide, Firebase, Figtree e Bodoni Moda. I
          testi delle licenze:
        </p>
        <List>
          <li><a href={licence('componenti.txt')} className="text-white underline">componenti software</a></li>
          <li><a href={licence('altre.txt')} className="text-white underline">caratteri e altri componenti</a></li>
        </List>
      </Section>
    </div>
  </main>
);

export default PrivacyPage;
