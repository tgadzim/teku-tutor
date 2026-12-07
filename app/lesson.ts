export const gardenLesson = {
  version: "year4-english-garden-v1",
  title: "The class garden visit",
  minutes: 30,
  objective: "Find at least four of five details independently and point to a supporting phrase.",
  standard: "Candidate SK English Year 4 learning standard 3.2.2",
  source: "https://asiemodel.net/wp-content/uploads/2022/08/003_DSKP_KSSR_Semakan_2017_BI_SK_Thn4-print.pdf#page=45",
  steps: [
    "4 min: Ask what to check before a class visit. Introduce meet, bring, and collect.",
    "6 min: Model scanning with “On Tuesday, the art club meets in Room 3.” Circle where and underline Room 3.",
    "4 min: Read the passage and find how the pupils will travel. Let the learner reveal the phrase after answering.",
    "12 min: Complete the five questions with the passage visible. Record any prompts.",
    "4 min: Ask for one supporting phrase and decide what to practise next.",
  ],
  passage: [
    "On Thursday, Class 4 will visit the school garden. The pupils will meet at the library at 8:30 in the morning. They will walk to the garden with their teacher. Each pupil should bring a water bottle and a small notebook.",
    "At the garden, the pupils will look for butterflies near the yellow flowers. They will draw one plant in their notebooks. Before they leave, each group will collect three dry leaves for a class display.",
  ],
  questions: [
    "On which day will Class 4 visit the garden?",
    "Where will the pupils meet?",
    "What time will they meet?",
    "Which two things should each pupil bring?",
    "How many dry leaves will each group collect?",
  ],
  answers: ["Thursday", "At the library", "8:30 in the morning", "A water bottle and a small notebook (both required)", "Three"],
} as const;

export const levels = ["Pre-school", "Year 1", "Year 2", "Year 3", "Year 4", "Year 5", "Year 6"] as const;
export const masteryStates = ["Not yet judged", "Introduced", "Practising", "Secure", "Needs review"] as const;
