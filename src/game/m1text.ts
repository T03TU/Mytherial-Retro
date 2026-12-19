/** Shape of content/text/m1.json with built-in fallbacks so the game still runs without it. */

export interface M1Text {
  title: string;
  subtitle: string;
  levelName: string;
  intro: string[];
  victory: string[];
  defeat: string[];
  intermission: string;
  weaponDescriptions: Record<string, string>;
  enemyNames: Record<string, string>;
  enemyLore: Record<string, string>;
  tipStrings: string[];
  secretMessages: string[];
}

export const DEFAULT_M1_TEXT: M1Text = {
  title: "MYTHERIAL",
  subtitle: "THE ASHEN CRYPT",
  levelName: "The Ashen Crypt",
  intro: [
    "The Greyford Marches sleep uneasily beneath a low autumn sky. Old roads end at barrows no living hand has tended for an age.",
    "Beneath these hills lies the Ashen Crypt, raised as a prison for the Ashen Warden: charred armour, old fire, and a grudge that outlived its own heart.",
    "Take up iron and ember, wanderer. Cut your way through the dark, break the Warden's vigil, and carry what you find back to Greyford.",
  ],
  victory: [
    "The Ashen Warden falls. The fire in his breast cracks and dims, and nothing burns beneath the hill.",
    "On the black throne lies the Ashen Crown, and it is cold. Take it to the scholars of the Mountain Academy in the far north. Only never wear it.",
    "Above the barrow, the road runs down through the Marches to Greyford town. The road is long.",
  ],
  defeat: ["The dark closes over you. The Ashen Crypt keeps another wanderer.", "Rise, and face the dark again."],
  intermission: "The Warden's fire is out. Count what you carried from the dark.",
  weaponDescriptions: {
    sword: "An honest iron blade: quick in the hand and deadly at arm's length.",
    axe: "A bearded war axe that bites through bone, though slow to return to guard.",
    bow: "A tall hunting bow that strikes from afar while arrows last.",
    ember: "A bolt of Veil-fire that bursts on impact and spends mana.",
    heal: "A pulse of golden light that knits flesh at the cost of mana.",
  },
  enemyNames: { ghoul: "Ghoul", skeleton: "Skeleton Warrior", spider: "Crypt Spider", cultist: "Ash Cultist", warden: "The Ashen Warden" },
  enemyLore: {},
  tipStrings: ["Hold Shift to run.", "F5 quick-saves and F9 quick-loads."],
  secretMessages: ["Secret found."],
};
