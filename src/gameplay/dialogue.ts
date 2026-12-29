import type {
  DialogueChoice,
  DialoguePrompt,
  ScenarioId,
  SpeechTone,
} from '../types.ts';

type DialogueTemplate = Omit<DialoguePrompt, 'timeLeft'>;

export interface DialogueEvaluation {
  choice: DialogueChoice;
  suspicionDelta: number;
  npcReply: string;
  tone: SpeechTone;
  isFeral: boolean;
  isAwkward: boolean;
  telemetryNote?: string;
}

export interface DialogueTimeoutEvaluation {
  suspicionDelta: number;
  npcReply: string;
  tone: SpeechTone;
  telemetryNote: string;
}

export const DIALOGUE_BANK: Record<ScenarioId, DialogueTemplate[]> = {
  interview: [
    {
      id: 'int_weakness',
      question: 'What would you say is your biggest professional weakness?',
      maxTime: 11,
      scenarioId: 'interview',
      choices: [
        {
          id: 'int_weakness_normal',
          text: 'I sometimes over-prepare spreadsheets before big deadlines.',
          kind: 'normal',
          suspicionDelta: -3,
          npcReply: 'Classic perfectionist. Very Synergy.',
        },
        {
          id: 'int_weakness_awkward',
          text: 'Bright ceiling lights and the sensation of having ankles.',
          kind: 'awkward',
          suspicionDelta: 12,
          npcReply: 'Interesting. We do have fluorescent bulbs.',
          telemetryNote: 'Cited "having ankles" as a core workplace vulnerability.',
        },
        {
          id: 'int_weakness_feral',
          text: 'I hiss at raccoons in dumpsters behind Wendy\'s. Turf wars.',
          kind: 'feral',
          suspicionDelta: 25,
          npcReply: 'HR does not sponsor fast-food perimeter disputes.',
          telemetryNote: 'Confessed to ongoing territorial warfare behind Wendy\'s.',
        },
      ],
    },
    {
      id: 'int_5year',
      question: 'Where do you see yourself in five years?',
      maxTime: 11,
      scenarioId: 'interview',
      choices: [
        {
          id: 'int_5year_normal',
          text: 'Leading cross-functional teams and hitting quarterly KPIs.',
          kind: 'normal',
          suspicionDelta: -2,
          npcReply: 'Solid trajectory. I like a man with buzzwords.',
        },
        {
          id: 'int_5year_awkward',
          text: 'Still approximately this tall, probably inside the same coat.',
          kind: 'awkward',
          suspicionDelta: 13,
          npcReply: 'I certainly hope your height remains consistent.',
          telemetryNote: 'Expressed uncertainty regarding future vertical stature.',
        },
        {
          id: 'int_5year_feral',
          text: 'Hibernating under your loading dock on a mattress of receipts.',
          kind: 'feral',
          suspicionDelta: 26,
          npcReply: 'That is not part of our hybrid work policy.',
          telemetryNote: 'Requested sub-dock hibernation rights in 5-year plan.',
        },
      ],
    },
    {
      id: 'int_401k',
      question: 'Do you have any questions about our 401(k) matching?',
      maxTime: 10,
      scenarioId: 'interview',
      choices: [
        {
          id: 'int_401k_normal',
          text: 'Does the 4% match vest immediately or over two years?',
          kind: 'normal',
          suspicionDelta: -4,
          npcReply: 'Sharp question. Two-year cliff, standard stuff.',
        },
        {
          id: 'int_401k_awkward',
          text: 'Is that four hundred and one... shiny buttons?',
          kind: 'awkward',
          suspicionDelta: 14,
          npcReply: 'No, Hugh. Those are retirement dollars.',
          telemetryNote: 'Attempted to negotiate 401(k) matching in shiny buttons.',
        },
        {
          id: 'int_401k_feral',
          text: '*Aggressive low chitter* — pay us in unwashed aluminum foil.',
          kind: 'feral',
          suspicionDelta: 27,
          npcReply: 'Wait—did you just say "us"? And why did you chirp?',
          telemetryNote: 'Hissed and demanded aluminum foil instead of a 401(k).',
        },
      ],
    },
    {
      id: 'int_teamwork',
      question: 'How would you describe your teamwork style?',
      maxTime: 10.5,
      scenarioId: 'interview',
      choices: [
        {
          id: 'int_teamwork_normal',
          text: 'Collaborative, communicative, and aligned on shared goals.',
          kind: 'normal',
          suspicionDelta: -2,
          npcReply: 'Wonderful. Alignment is our love language.',
        },
        {
          id: 'int_teamwork_awkward',
          text: 'Me and the boys work best in tight vertical alignment.',
          kind: 'awkward',
          suspicionDelta: 13,
          npcReply: '"Me and the boys"? Is that a metaphor for hustle?',
          telemetryNote: 'Described teamwork as "tight vertical alignment."',
        },
        {
          id: 'int_teamwork_feral',
          text: 'I operate seamlessly until Dave drops a grape near my shins.',
          kind: 'feral',
          suspicionDelta: 24,
          npcReply: 'Who is Dave? Are you wearing a Bluetooth earpiece?',
          telemetryNote: 'Referenced an unseen subordinate named Dave inside slacks.',
        },
      ],
    },
    {
      id: 'int_torso',
      question: 'Quick question—why is your torso breathing independently?',
      maxTime: 9.5,
      scenarioId: 'interview',
      choices: [
        {
          id: 'int_torso_normal',
          text: 'Diaphragmatic box-breathing. Great for interview composure.',
          kind: 'normal',
          suspicionDelta: -1,
          npcReply: 'Ah, mindfulness. Respect.',
        },
        {
          id: 'int_torso_awkward',
          text: 'My lungs simply enjoy doing the wave before lunch.',
          kind: 'awkward',
          suspicionDelta: 14,
          npcReply: 'Your ribcage just blinked at me, Hugh.',
          telemetryNote: 'Claimed ribcage was "doing the wave" for wellness.',
        },
        {
          id: 'int_torso_feral',
          text: 'Quit slouching, Kevin, he\'s looking straight at our buttons!',
          kind: 'feral',
          suspicionDelta: 28,
          npcReply: 'I am definitely going to email Security about Kevin.',
          telemetryNote: 'Audibly reprimanded "Kevin" from the abdominal region.',
        },
      ],
    },
  ],
  grocery: [
    {
      id: 'gro_weather',
      question: 'Crazy weather we are having today, huh?',
      maxTime: 10.5,
      scenarioId: 'grocery',
      choices: [
        {
          id: 'gro_weather_normal',
          text: 'Sure is! At least the humidity finally broke this afternoon.',
          kind: 'normal',
          suspicionDelta: -3,
          npcReply: 'Right? Perfect for staying indoors.',
        },
        {
          id: 'gro_weather_awkward',
          text: 'Yes. The sky-dampness is optimal for mud-sniffing.',
          kind: 'awkward',
          suspicionDelta: 11,
          npcReply: 'Uh... yeah, totally. Great garden weather.',
          telemetryNote: 'Referred to rain as "optimal sky-dampness for mud-sniffing."',
        },
        {
          id: 'gro_weather_feral',
          text: 'Thunder means the alley bins unlock automatically.',
          kind: 'feral',
          suspicionDelta: 23,
          npcReply: 'Sir, please step back from the rotisserie case.',
          telemetryNote: 'Explained dumpster lid physics to a teen cashier.',
        },
      ],
    },
    {
      id: 'gro_bag',
      question: 'Paper or plastic today, sir?',
      maxTime: 10,
      scenarioId: 'grocery',
      choices: [
        {
          id: 'gro_bag_normal',
          text: 'Paper, please. Keeps the groceries nicely stacked.',
          kind: 'normal',
          suspicionDelta: -2,
          npcReply: 'Paper it is. Double-bagged?',
        },
        {
          id: 'gro_bag_awkward',
          text: 'Whichever one makes the louder crinkle when sat on.',
          kind: 'awkward',
          suspicionDelta: 12,
          npcReply: 'Please do not sit on the bags in Lane 4.',
          telemetryNote: 'Requested bags based on acoustic crinkle potential.',
        },
        {
          id: 'gro_bag_feral',
          text: 'No bag—I\'ll just shove everything straight down my collar.',
          kind: 'feral',
          suspicionDelta: 24,
          npcReply: 'That sounds deeply unhygienic and vaguely illegal.',
          telemetryNote: 'Offered to transport dairy inside trench coat torso.',
        },
      ],
    },
    {
      id: 'gro_rewards',
      question: 'Do you have a NormalMart Loyalty Rewards phone number?',
      maxTime: 10.5,
      scenarioId: 'grocery',
      choices: [
        {
          id: 'gro_rewards_normal',
          text: 'No thanks, just paying normal full-price human money today.',
          kind: 'normal',
          suspicionDelta: 0,
          npcReply: 'Fair enough, total is on the pad.',
        },
        {
          id: 'gro_rewards_awkward',
          text: '555... um... bark bark... four.',
          kind: 'awkward',
          suspicionDelta: 13,
          npcReply: 'The keypad does not have a "bark" button, chief.',
          telemetryNote: 'Attempted to enter loyalty phone number as "bark bark four."',
        },
        {
          id: 'gro_rewards_feral',
          text: 'I don\'t need points, I know when you throw out the bagels.',
          kind: 'feral',
          suspicionDelta: 25,
          npcReply: 'Manager to Lane 4, bring the padlock for the bakery bin.',
          telemetryNote: 'Bragged about knowing NormalMart bagel disposal schedule.',
        },
      ],
    },
    {
      id: 'gro_rattling',
      question: 'Excuse me... why is your trench coat rattling like that?',
      maxTime: 9.5,
      scenarioId: 'grocery',
      choices: [
        {
          id: 'gro_rattling_normal',
          text: 'Just my keys and a thermos. Very normal commuter pockets.',
          kind: 'normal',
          suspicionDelta: -2,
          npcReply: 'Gotcha. Those metal bottles are loud.',
        },
        {
          id: 'gro_rattling_awkward',
          text: 'My skeleton is excited about the discount bread.',
          kind: 'awkward',
          suspicionDelta: 14,
          npcReply: 'Yeah, that does not sound like bones.',
          telemetryNote: 'Blamed loud coat rattling on an "excited skeleton."',
        },
        {
          id: 'gro_rattling_feral',
          text: 'It\'s not theft if the middle guy only eats the Tic-Tacs!',
          kind: 'feral',
          suspicionDelta: 27,
          npcReply: 'I am definitely calling loss prevention.',
          telemetryNote: 'Implicated "the middle guy" in active Tic-Tac embezzlement.',
        },
      ],
    },
  ],
  date: [
    {
      id: 'date_hobbies',
      question: 'So, Hugh, what are your favorite hobbies?',
      maxTime: 11,
      scenarioId: 'date',
      choices: [
        {
          id: 'date_hobbies_normal',
          text: 'Cooking, long walks, and reading moderately long biographies.',
          kind: 'normal',
          suspicionDelta: -3,
          npcReply: 'Oh, how charming! I love a thoughtful reader.',
        },
        {
          id: 'date_hobbies_awkward',
          text: 'Standing upright in beige linen for 14 consecutive hours.',
          kind: 'awkward',
          suspicionDelta: 12,
          npcReply: 'That sounds... very specific and mildly exhausting.',
          telemetryNote: 'Listed "standing upright in beige linen" as a hobby.',
        },
        {
          id: 'date_hobbies_feral',
          text: 'Nocturnal foraging and washing cotton candy until it vanishes.',
          kind: 'feral',
          suspicionDelta: 25,
          npcReply: 'Are you okay? Did you just lick your cuff?',
          telemetryNote: 'Claimed favorite hobby was "nocturnal foraging."',
        },
      ],
    },
    {
      id: 'date_wine',
      question: 'What do you think of the house champagne?',
      maxTime: 10.5,
      scenarioId: 'date',
      choices: [
        {
          id: 'date_wine_normal',
          text: 'Crisp, lively bubbles, with a lovely dry finish.',
          kind: 'normal',
          suspicionDelta: -3,
          npcReply: 'I knew you had refined taste.',
        },
        {
          id: 'date_wine_awkward',
          text: 'Spicy water! It attacks my whiskers—I mean, mustache.',
          kind: 'awkward',
          suspicionDelta: 13,
          npcReply: 'You don\'t have a mustache, Hugh.',
          telemetryNote: 'Called vintage champagne "spicy water" and referenced whiskers.',
        },
        {
          id: 'date_wine_feral',
          text: 'Not as tangy as rain pooling on a dumpster lid, 6/10.',
          kind: 'feral',
          suspicionDelta: 26,
          npcReply: 'Waiter, could I see the check... and maybe a broom?',
          telemetryNote: 'Compared French champagne unfavorably to dumpster rainwater.',
        },
      ],
    },
    {
      id: 'date_childhood',
      question: 'Tell me a favorite childhood memory.',
      maxTime: 11,
      scenarioId: 'date',
      choices: [
        {
          id: 'date_childhood_normal',
          text: 'Learning to ride a bike down our quiet maple-lined street.',
          kind: 'normal',
          suspicionDelta: -2,
          npcReply: 'Aww, that sounds like a postcard.',
        },
        {
          id: 'date_childhood_awkward',
          text: 'Being born completely average inside a hollow oak tree.',
          kind: 'awkward',
          suspicionDelta: 14,
          npcReply: 'Was your family... aggressively outdoorsy?',
          telemetryNote: 'Stated birthplace as "inside a hollow oak tree."',
        },
        {
          id: 'date_childhood_feral',
          text: 'My two brothers and I defeated a golden retriever for a bagel.',
          kind: 'feral',
          suspicionDelta: 25,
          npcReply: 'Wait—three of you fought a dog over carbs?',
          telemetryNote: 'Recounted childhood bagel ambush against a golden retriever.',
        },
      ],
    },
    {
      id: 'date_breadbasket',
      question: 'Why are you staring so intensely at the breadbasket?',
      maxTime: 9.5,
      scenarioId: 'date',
      choices: [
        {
          id: 'date_breadbasket_normal',
          text: 'Just admiring the rustic crust. This bistro really bakes well.',
          kind: 'normal',
          suspicionDelta: -2,
          npcReply: 'Their sourdough really is unfair.',
        },
        {
          id: 'date_breadbasket_awkward',
          text: 'My third—er, my single—stomach respects the warmth.',
          kind: 'awkward',
          suspicionDelta: 13,
          npcReply: 'Did you almost say "third stomach"?',
          telemetryNote: 'Nearly disclosed having three separate stomachs.',
        },
        {
          id: 'date_breadbasket_feral',
          text: 'If you blink, the entire wicker basket disappears forever.',
          kind: 'feral',
          suspicionDelta: 24,
          npcReply: 'Okay, I am gripping my dinner roll now.',
          telemetryNote: 'Threatened to steal the entire wicker breadbasket.',
        },
      ],
    },
    {
      id: 'date_goodbye',
      question: 'Before we head out—what is your charming goodbye compliment?',
      maxTime: 10.5,
      scenarioId: 'date',
      choices: [
        {
          id: 'date_goodbye_normal',
          text: 'Tonight was wonderful. Your laugh made the whole room brighter.',
          kind: 'normal',
          suspicionDelta: -4,
          npcReply: 'Stop it, you charmer! Definitely a second date.',
        },
        {
          id: 'date_goodbye_awkward',
          text: 'You have remarkably sturdy knuckles and great ambient warmth.',
          kind: 'awkward',
          suspicionDelta: 12,
          npcReply: 'Thank you... I think? Very anatomical.',
          telemetryNote: 'Complimented date\'s "sturdy knuckles" as a romantic closer.',
        },
        {
          id: 'date_goodbye_feral',
          text: 'You smell better than a warm Taco Bell bin in July. M\'lady.',
          kind: 'feral',
          suspicionDelta: 26,
          npcReply: 'And the magic is officially dead. Goodnight, sir.',
          telemetryNote: 'Delivered a Taco Bell dumpster compliment to conclude date.',
        },
      ],
    },
  ],
  endless: [
    {
      id: 'end_tax',
      question: 'Humanity Exam: Which is your favorite tax bracket?',
      maxTime: 9.5,
      scenarioId: 'endless',
      choices: [
        {
          id: 'end_tax_normal',
          text: 'Whichever one funds nice sidewalks and clear filing forms.',
          kind: 'normal',
          suspicionDelta: -3,
          npcReply: 'Civic-minded. Passable answer.',
        },
        {
          id: 'end_tax_awkward',
          text: 'The one shaped like a triangle of shiny paper.',
          kind: 'awkward',
          suspicionDelta: 12,
          npcReply: 'Tax brackets are not origami, Mr. Mann.',
          telemetryNote: 'Thought tax brackets were geometric shiny paper.',
        },
        {
          id: 'end_tax_feral',
          text: 'We claim two dependents: Legs and Arms.',
          kind: 'feral',
          suspicionDelta: 25,
          npcReply: 'Flagging this file directly to the IRS.',
          telemetryNote: 'Tried to claim "Legs and Arms" as tax dependents.',
        },
      ],
    },
    {
      id: 'end_breath',
      question: 'Quick audit: What is your normal resting breathing frequency?',
      maxTime: 9,
      scenarioId: 'endless',
      choices: [
        {
          id: 'end_breath_normal',
          text: 'Around twelve to sixteen calm breaths per minute.',
          kind: 'normal',
          suspicionDelta: -3,
          npcReply: 'Textbook mammal performance.',
        },
        {
          id: 'end_breath_awkward',
          text: 'Roughly 48 rapid sniffs per minute when cheese is nearby.',
          kind: 'awkward',
          suspicionDelta: 14,
          npcReply: 'That sounds like a hound, not an executive.',
          telemetryNote: 'Reported resting breath rate of 48 cheese-sniffs/minute.',
        },
        {
          id: 'end_breath_feral',
          text: 'Three synchronized wheezes followed by a tiny shriek.',
          kind: 'feral',
          suspicionDelta: 26,
          npcReply: 'Synchronized? Are you harmonizing?',
          telemetryNote: 'Admitted to breathing in three-part raccoon harmony.',
        },
      ],
    },
    {
      id: 'end_foil',
      question: 'Word association: What comes to mind for "shiny aluminum foil"?',
      maxTime: 9,
      scenarioId: 'endless',
      choices: [
        {
          id: 'end_foil_normal',
          text: 'Covering leftover lasagna in the refrigerator.',
          kind: 'normal',
          suspicionDelta: -2,
          npcReply: 'Boringly correct. Next question.',
        },
        {
          id: 'end_foil_awkward',
          text: 'Fine heirloom jewelry that crunches.',
          kind: 'awkward',
          suspicionDelta: 13,
          npcReply: 'Stop rubbing your palms together like that.',
          telemetryNote: 'Classified aluminum foil as "fine heirloom jewelry."',
        },
        {
          id: 'end_foil_feral',
          text: 'OH GOD GIMME—ahem, I mean, recyclable metal sheet.',
          kind: 'feral',
          suspicionDelta: 27,
          npcReply: 'Your elbow just lunged at my stapler.',
          telemetryNote: 'Lost composure during aluminum foil word association.',
        },
      ],
    },
    {
      id: 'end_license',
      question: 'Did you remember to bring your driver\'s license today?',
      maxTime: 9.5,
      scenarioId: 'endless',
      choices: [
        {
          id: 'end_license_normal',
          text: 'Yes, right in my wallet alongside my transit card.',
          kind: 'normal',
          suspicionDelta: -2,
          npcReply: 'Very orderly. Good.',
        },
        {
          id: 'end_license_awkward',
          text: 'I left it on the windshield of a sedan I licked.',
          kind: 'awkward',
          suspicionDelta: 15,
          npcReply: 'Why would you lick a sedan?',
          telemetryNote: 'Confessed to licking a parked sedan.',
        },
        {
          id: 'end_license_feral',
          text: 'I operate pedals by teamwork; top guy yells "left!"',
          kind: 'feral',
          suspicionDelta: 28,
          npcReply: 'Calling the DMV and Animal Control simultaneously.',
          telemetryNote: 'Disclosed multi-operator trench coat driving technique.',
        },
      ],
    },
    {
      id: 'end_microwave',
      question: 'Office etiquette: What belongs in the breakroom microwave?',
      maxTime: 9.5,
      scenarioId: 'endless',
      choices: [
        {
          id: 'end_microwave_normal',
          text: 'Sealed leftovers and soups—never fish or metal spoons.',
          kind: 'normal',
          suspicionDelta: -3,
          npcReply: 'Finally, someone who reads the sign.',
        },
        {
          id: 'end_microwave_awkward',
          text: 'Soggy croutons and one slightly warm shiny pebble.',
          kind: 'awkward',
          suspicionDelta: 13,
          npcReply: 'Please stop putting pebbles in appliances.',
          telemetryNote: 'Advocated microwaving "one slightly warm shiny pebble."',
        },
        {
          id: 'end_microwave_feral',
          text: 'Whatever falls off Linda\'s plate before she turns around.',
          kind: 'feral',
          suspicionDelta: 24,
          npcReply: 'Linda said her sandwich mysteriously skittered away.',
          telemetryNote: 'Confessed to breakroom sandwich skittering.',
        },
      ],
    },
    {
      id: 'end_beverage',
      question: 'Care for a normal human beverage before we continue?',
      maxTime: 9,
      scenarioId: 'endless',
      choices: [
        {
          id: 'end_beverage_normal',
          text: 'A glass of still water at room temperature, thank you.',
          kind: 'normal',
          suspicionDelta: -2,
          npcReply: 'Aggressively normal. Impressive.',
        },
        {
          id: 'end_beverage_awkward',
          text: 'Tap water in a bowl low enough for my... hands.',
          kind: 'awkward',
          suspicionDelta: 13,
          npcReply: 'We only have tall mugs, Mr. Mann.',
          telemetryNote: 'Requested drinking water from a floor-level bowl.',
        },
        {
          id: 'end_beverage_feral',
          text: 'Warm puddle tea steeped with cigarette butts and dreams.',
          kind: 'feral',
          suspicionDelta: 26,
          npcReply: 'That is not on the Keurig carousel.',
          telemetryNote: 'Ordered "warm puddle tea" during Humanity Exam.',
        },
      ],
    },
  ],
};

function shuffleChoices(
  choices: [DialogueChoice, DialogueChoice, DialogueChoice],
): [DialogueChoice, DialogueChoice, DialogueChoice] {
  const copy = [choices[0], choices[1], choices[2]];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return [copy[0], copy[1], copy[2]];
}

function findPromptById(scenarioId: ScenarioId, specificId: string): DialogueTemplate | undefined {
  const local = DIALOGUE_BANK[scenarioId].find((p) => p.id === specificId);
  if (local) return local;
  for (const key of Object.keys(DIALOGUE_BANK) as ScenarioId[]) {
    const match = DIALOGUE_BANK[key].find((p) => p.id === specificId);
    if (match) return match;
  }
  return undefined;
}

export function createDialoguePrompt(
  scenarioId: ScenarioId,
  usedIds: Set<string>,
  specificId?: string,
): DialoguePrompt {
  let template: DialogueTemplate | undefined;

  if (specificId) {
    template = findPromptById(scenarioId, specificId);
  }

  if (!template) {
    const pool = DIALOGUE_BANK[scenarioId];
    let available = pool.filter((item) => !usedIds.has(item.id));
    if (available.length === 0) {
      for (const item of pool) {
        usedIds.delete(item.id);
      }
      available = pool;
    }
    const index = Math.floor(Math.random() * available.length);
    template = available[index];
  }

  usedIds.add(template.id);

  return {
    id: template.id,
    question: template.question,
    maxTime: template.maxTime,
    timeLeft: template.maxTime,
    scenarioId: template.scenarioId,
    choices: shuffleChoices(template.choices),
  };
}

export function evaluateDialogueChoice(
  prompt: DialoguePrompt,
  choiceIndex: 0 | 1 | 2,
): DialogueEvaluation {
  const choice = prompt.choices[choiceIndex];
  const isFeral = choice.kind === 'feral';
  const isAwkward = choice.kind === 'awkward';
  const tone: SpeechTone = isFeral
    ? 'alarmed'
    : isAwkward
      ? 'suspicious'
      : choice.suspicionDelta < 0
        ? 'impressed'
        : 'neutral';

  return {
    choice,
    suspicionDelta: choice.suspicionDelta,
    npcReply: choice.npcReply,
    tone,
    isFeral,
    isAwkward,
    telemetryNote: choice.telemetryNote,
  };
}

const TIMEOUT_REMARKS = [
  '...Are you blinking? Or buffering? That was 10 seconds of pure stare.',
  'Silence is a bold negotiation tactic. Mostly terrifying, though.',
  'Hello? Is anyone steering that trench coat?',
];

export function evaluateDialogueTimeout(prompt: DialoguePrompt): DialogueTimeoutEvaluation {
  const index = prompt.id.length % TIMEOUT_REMARKS.length;
  return {
    suspicionDelta: 16,
    npcReply: TIMEOUT_REMARKS[index],
    tone: 'suspicious',
    telemetryNote: `Froze in dead silence for ${Math.round(prompt.maxTime)}s after: "${prompt.question}"`,
  };
}
