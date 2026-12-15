/*
 * Хичээлийн материал
 * ------------------
 * Энэ файлыг засаад сайтаа шинэчилнэ. index.html-ийг хөтчөөр дахин нээхэд хангалттай.
 *
 * Хичээл (course):
 *   id          - давтагдахгүй богино нэр (жишээ: "um")
 *   title       - дэлгэцэнд харагдах нэр
 *   badge       - жагсаалтад харагдах товч тэмдэг (жишээ: "У")
 *   description - (сонголтоор) товч тайлбар
 *   topics      - сэдвийн массив
 *
 * Сэдэв (topic):
 *   id          - давтагдахгүй нэр
 *   title       - сэдвийн нэр
 *   summary     - (сонголтоор) товч тайлбар
 *   notes       - мөрүүдийн массив. **тодруулах**, *налуулах*, `код`,
 *                 "- " жагсаалт дэмжигдэнэ.
 *   flashcards  - [{ front: "асуулт", back: "хариулт" }]
 *   quiz        - [{ question, options: [...], answer: 0, explanation }]
 *                 answer нь 0-ээс эхэлсэн индекс.
 */
window.COURSE_DATA = [
  {
    id: "khuvrag-20",
    title: "20 хувраг",
    badge: "20",
    topics: [
      {
        id: "example",
        title: "Жишээ сэдэв (устгаж болно)",
        summary: "Материал хэрхэн нэмэгддэгийг харуулсан жишээ.",
        notes: [
          "Энэ бол жишээ тэмдэглэл. **Тодруулсан** үг, *налуу* үг, `код` бичиж болно.",
          "- Жагсаалтын эхний мөр",
          "- Жагсаалтын хоёр дахь мөр"
        ],
        flashcards: [
          { front: "Флаш картын урд тал: асуулт", back: "Ар тал: хариулт" }
        ],
        quiz: [
          {
            question: "Жишээ асуулт: аль нь зөв хариулт вэ?",
            options: ["Эхний буруу хариулт", "Зөв хариулт", "Хоёр дахь буруу хариулт"],
            answer: 1,
            explanation: "Зөв хариулт нь хоёр дахь сонголт (answer: 1)."
          }
        ]
      }
    ]
  },
  {
    id: "samsug",
    title: "Самсүг",
    badge: "С",
    topics: [
      { id: "luidan-ranlug", title: "Лүйдангийн ранлүг", notes: [], flashcards: [], quiz: [] },
      { id: "shinai-lhagton", title: "Шинай лхагтонгийн Цанид, давшад, сүндү бэлцал", notes: [], flashcards: [], quiz: [] },
      { id: "niwa-dujed", title: "Нива, дүжэд", notes: [], flashcards: [], quiz: [] },
      { id: "lelo-eeva", title: "Лэлогийн еэва", notes: [], flashcards: [], quiz: [] },
      { id: "migba-shi", title: "Мигба ши-гийн нэр, жадба намжүн", notes: [], flashcards: [], quiz: [] },
      { id: "ijod-shi", title: "Ижод ши", notes: [], flashcards: [], quiz: [] },
      { id: "jinwi-goodbi", title: "Жинвий Цанид, Годбийн цанид", notes: [], flashcards: [], quiz: [] }
    ]
  },
  { id: "zod", title: "Зод", badge: "З", topics: [] },
  { id: "jodjug", title: "Жоджүг", badge: "Ж", topics: [] },
  { id: "um", title: "Ум", badge: "У", topics: [] }
];
