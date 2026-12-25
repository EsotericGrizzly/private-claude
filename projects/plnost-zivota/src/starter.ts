import type { Board, Gauge } from "./board.ts";

const gauge = (id: string, name: string, ten: string): Gauge => ({ id, name, ten, step: "", log: [] });

/** What a new board starts with. The repo is public: only general wording here, nobody's own ratings or goals. */
export const starter = (): Board => ({
  v: 1,
  updated: 0,
  areas: [
    {
      id: "finance",
      name: "Finanční hojnost",
      gauges: [
        gauge("fin-prijem", "Příjem", "Vydělávám tolik, kolik potřebuju na život, jaký chci."),
        gauge("fin-rezerva", "Rezerva", "Mám stranou peníze na šest měsíců života."),
        gauge("fin-majetek", "Majetek a investice", "Majetek by mě uživil, i kdybych nepracoval."),
        gauge("fin-klid", "Klid kolem peněz", "Na peníze myslím, když chci, ne když musím."),
      ],
    },
    {
      id: "cas",
      name: "Časová svoboda",
      gauges: [
        gauge("cas-volno", "Volný čas", "Každý týden mám aspoň jeden celý den jen pro sebe."),
        gauge("cas-kalendar", "Vláda nad kalendářem", "O svém dni rozhoduju já, ne schůzky ostatních."),
        gauge("cas-odpocinek", "Odpočinek", "Odpočívám bez výčitek a mám dost energie."),
      ],
    },
    {
      id: "rodina",
      name: "Rodina",
      gauges: [
        gauge("rod-cas", "Čas s rodinou", "Vídáme se tak často, jak si přejeme."),
        gauge("rod-vztahy", "Vztahy", "Je nám spolu dobře a mluvíme spolu otevřeně."),
        gauge("rod-opora", "Opora", "Vím, že se na sebe můžeme spolehnout."),
      ],
    },
    {
      id: "pratele",
      name: "Přátelé",
      gauges: [
        gauge("pra-cas", "Čas s přáteli", "S přáteli se vídám každý týden."),
        gauge("pra-blizkost", "Blízkost", "Mám lidi, se kterými můžu mluvit o čemkoli."),
        gauge("pra-parta", "Parta", "Patřím mezi lidi, se kterými sdílím kus života."),
      ],
    },
    {
      id: "volnycas",
      name: "Volnočasové aktivity",
      gauges: [
        gauge("vol-priroda", "Příroda a pohyb", "Několikrát týdně jsem venku a hýbu se."),
        gauge("vol-hry", "Hry a zábava", "Každý týden si hraju a směju se."),
        gauge("vol-zazitky", "Zážitky", "Pořád mám před sebou něco, na co se těším."),
        gauge("vol-tvoreni", "Tvoření", "Tvořím věci, u kterých zapomínám na čas."),
      ],
    },
  ],
});
