export const BOOKS = [
  {
    id: "hindi", title: "Hindi", subtitle: "हिंदी पाठमाला", pages: 136, className: "hindi", scribble: "VII-B", roll: "24", doodle: "पढ़ना है!",
    chapters: ["दो बैलों की कथा", "कबीर की साखियाँ", "चिड़िया की बच्ची", "नीलकंठ"],
    passages: [
      ["हीरा और मोती साथ-साथ खेतों में काम करते थे।", "दोनों में गहरी मित्रता थी।", "मुसीबत में वे एक-दूसरे का साथ नहीं छोड़ते थे।"],
      ["ऐसी वाणी बोलिए, मन का आपा खोय।", "औरन को शीतल करे, आपहुं शीतल होय।", "कबीर के दोहे जीवन की सरल सीख देते हैं।"],
      ["छोटी चिड़िया खिड़की पर बैठी थी।", "आकाश में बादल धीरे-धीरे तैर रहे थे।", "उसने पहली बार अपने पंख फैलाए।"],
      ["नीलकंठ के पंख धूप में चमक उठे।", "वह आँगन में निर्भय होकर घूमता था।", "उसकी चाल में एक अनोखा गर्व था।"],
    ],
  },
  {
    id: "social-studies", title: "Social Studies", subtitle: "People · Places · Past", pages: 284, className: "social", scribble: "VII-B", roll: "24", doodle: "boring",
    chapters: ["The Delhi Sultanate", "Inside Our Earth", "Growing Up as Boys and Girls", "Markets Around Us"],
    passages: [
      ["Delhi became an important capital in the twelfth century.", "New dynasties built cities, forts and places of worship.", "Inscriptions help historians read their past."],
      ["The earth has three main layers: crust, mantle and core.", "Rocks are made of one or more minerals.", "Heat and pressure slowly change their form."],
      ["Society often assigns different roles to boys and girls.", "These expectations vary across places and time.", "Equal work deserves equal respect."],
      ["A weekly market has many shops in one place.", "Buyers compare price, quality and choice.", "Goods may pass through many hands before reaching us."],
    ],
  },
  {
    id: "maths", title: "Mathematics", subtitle: "Workbook · Part II", pages: 312, className: "maths", scribble: "VII-B", roll: "24", doodle: "sums 😖",
    chapters: ["Fractions and Decimals", "Simple Equations", "Lines and Angles", "Perimeter and Area"],
    passages: [
      ["3/4 + 1/8 = 7/8", "To multiply fractions, multiply the numerators.", "Write the answer in its simplest form."],
      ["x + 7 = 19", "Subtract 7 from both sides.", "Therefore, x = 12."],
      ["Vertically opposite angles are equal.", "A straight angle measures 180°.", "Complementary angles add up to 90°."],
      ["Area of a rectangle = length × breadth", "Perimeter = 2 × (length + breadth)", "Always write the correct square unit."],
    ],
  },
  {
    id: "science", title: "Everyday Science", subtitle: "Learning by doing", pages: 246, className: "science", scribble: "VII-B", roll: "24", doodle: "lab file?",
    chapters: ["Nutrition in Plants", "Heat", "Acids, Bases and Salts", "Motion and Time"],
    passages: [
      ["Green plants make food by photosynthesis.", "Leaves take in carbon dioxide through stomata.", "Sunlight provides the energy for this process."],
      ["Heat flows from a hotter object to a colder one.", "Clinical thermometers measure body temperature.", "Sea breeze usually blows during the day."],
      ["Litmus is a natural indicator.", "Acids turn blue litmus red.", "Neutralisation produces salt and water."],
      ["Speed = distance ÷ time", "A simple pendulum repeats its motion.", "The SI unit of speed is metre per second."],
    ],
  },
  {
    id: "english-grammar", title: "English Grammar", subtitle: "Words & sentences", pages: 192, className: "english", scribble: "VII-B", roll: "24", doodle: "tenses ugh",
    chapters: ["Nouns and Pronouns", "The Present Tense", "Active and Passive Voice", "Direct and Indirect Speech"],
    passages: [
      ["A noun names a person, place, animal or thing.", "A pronoun takes the place of a noun.", "Riya found her notebook under the desk."],
      ["The simple present describes habits and facts.", "She walks to school every morning.", "The earth moves around the sun."],
      ["Active: The class rang the bell.", "Passive: The bell was rung by the class.", "The object moves to the subject position."],
      ["Maya said, “I finished my homework.”", "Maya said that she had finished her homework.", "Pronouns and tense may change in reported speech."],
    ],
  },
  {
    id: "rough-notebook", title: "ROUGH", subtitle: "Notebook", pages: 96, className: "rough", scribble: "VII-B", roll: "24", doodle: "do not read!",
    chapters: ["Last Bench Notes", "Important Sums", "Match Plans", "Things to Remember"],
    passages: [
      ["PT after lunch — do not forget shoes", "Ask Rohan for the blue pen", "Maths homework: questions 4, 6 and 8"],
      ["17 × 8 = 136", "LCM of 12 and 18 = 36", "check this again before class!"],
      ["Ashish bats first", "one flip = one ball", "winner gets the orange candy"],
      ["Science file on Friday", "Library book is inside the desk", "FLAMES after the last period?"],
    ],
  },
] as const;

export type Book = (typeof BOOKS)[number];
export type BookId = Book["id"];

export function getBook(id: string | null): Book | undefined {
  return BOOKS.find((book) => book.id === id);
}
