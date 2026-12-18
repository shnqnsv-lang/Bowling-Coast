/* ============================================================
   CONFIG.JS  ·  AQUÍ CAMBIAS TODO EL CONTENIDO DE LA APP
   No hace falta tocar app.js. Edita nombres, puntos, premios y colores.
   Guarda el archivo, sube los cambios y listo.
   ============================================================ */
window.APP_CONFIG = {

  /* Identidad ------------------------------------------------ */
  storageKey: "bolera_v1",        // nombre interno del guardado. Si haces otra app, cámbialo (p. ej. "app2_v1")
  appName: "Bowling Coast",   // ← nombre que se ve en la app
  tagline: "Juega, suma y canjea",
  headerEmoji: "🎳",
  logo: "icons/icon-192.png",   // imagen del logo en la cabecera. Borra esta línea para usar el emoji
  currency: "pts",                // texto junto a los puntos
  codePrefix: "BC",             // prefijo de los códigos de canje (BC-7K2X)
  welcomeName: "Jugador",         // nombre si el usuario no ha puesto el suyo

  /* Colores (modo oscuro) ------------------------------------- */
  theme: {
    bg: "#07162b",       // fondo (azul marino muy oscuro)
    bg2: "#123a63",      // degradado del fondo
    card: "#0e2442",     // tarjetas
    card2: "#173a66",    // tarjetas resaltadas
    accent: "#e0312c",   // color principal (rojo del logo)
    accent2: "#f2b84b",  // secundario (madera de la pista)
    accent3: "#ffe9b8"   // detalles y puntos (crema)
  },

  /* Actividades que suman puntos --------------------------------
     id    → identificador único, sin espacios ni tildes
     max   → veces que se puede registrar POR DÍA (1 = solo una vez)
     pts   → puntos por cada vez                                     */
  activities: [
    { id: "visit",     emoji: "🎳", name: "Visita a la bolera",        pts: 10, max: 1  },
    { id: "game",      emoji: "🎯", name: "Partida de bolos",          pts: 20, max: 5  },
    { id: "strike",    emoji: "⚡", name: "Strike",                    pts: 5,  max: 10 },
    { id: "spare",     emoji: "💥", name: "Spare",                     pts: 3,  max: 10 },
    { id: "arcade",    emoji: "🕹️", name: "Ronda en la recreativa",    pts: 5,  max: 10 },
    { id: "friend",    emoji: "🤝", name: "Vienes con un amigo",       pts: 15, max: 1  },
    { id: "challenge", emoji: "🏆", name: "Reto del día cumplido",     pts: 25, max: 1  }
  ],

  /* Premios canjeables ------------------------------------------- */
  rewards: [
    { id: "drink",  emoji: "🥤", name: "Refresco gratis",              cost: 60   },
    { id: "tokens", emoji: "🪙", name: "5 fichas de recreativa",       cost: 100  },
    { id: "shoes",  emoji: "👟", name: "Alquiler de zapatos gratis",   cost: 120  },
    { id: "free",   emoji: "🎳", name: "1 partida de bolos gratis",    cost: 250  },
    { id: "menu",   emoji: "🍕", name: "Menú pizza + bebida",          cost: 400  },
    { id: "party",  emoji: "🎉", name: "Pack cumpleaños (4 personas)", cost: 1000 }
  ],

  /* Niveles según los puntos TOTALES ganados (no bajan al canjear) */
  levels: [
    { name: "Bronce",   emoji: "🥉", min: 0    },
    { name: "Plata",    emoji: "🥈", min: 150  },
    { name: "Oro",      emoji: "🥇", min: 400  },
    { name: "Platino",  emoji: "💠", min: 900  },
    { name: "Diamante", emoji: "💎", min: 1800 }
  ],

  /* Bonus por racha: { días seguidos: puntos extra } ------------- */
  streakBonuses: { 3: 10, 7: 30, 14: 75, 30: 200 }
};
