export const BOOKS = [
  { id: "hindi", title: "Hindi", subtitle: "हिंदी पाठमाला", pages: 136, className: "hindi", scribble: "कक्षा 7" },
  { id: "social-studies", title: "Social Studies", subtitle: "People · Places · Past", pages: 284, className: "social", scribble: "VII B" },
  { id: "maths", title: "Mathematics", subtitle: "Workbook · Part II", pages: 312, className: "maths", scribble: "Sums" },
  { id: "science", title: "Everyday Science", subtitle: "Learning by doing", pages: 246, className: "science", scribble: "Lab" },
  { id: "english-grammar", title: "English Grammar", subtitle: "Words & sentences", pages: 192, className: "english", scribble: "7-A" },
  { id: "rough-notebook", title: "ROUGH", subtitle: "Notebook", pages: 96, className: "rough", scribble: "do not read!" },
] as const;

export type Book = (typeof BOOKS)[number];
export type BookId = Book["id"];

export function getBook(id: string | null): Book | undefined {
  return BOOKS.find((book) => book.id === id);
}
