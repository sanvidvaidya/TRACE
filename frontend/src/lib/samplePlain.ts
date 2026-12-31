/** A made-up letter. The plain versions were written by hand, so opening it needs no AI and sends nothing. */
export const SAMPLE_LETTER = `Your scan is on Thursday 14 January at 9:30 in Building C.
Kindly refrain from eating for 6 hours prior to your appointment; water is permitted until 8:30.
Do not wear jewellery, as metal interferes with the imaging procedure.
Should you be unable to attend, please notify the department no later than 11 January so that the slot can be reallocated.
Results will be communicated to your physician within 10 working days.`;
export const SAMPLE_PLAIN: Record<string, unknown[]> = {
  en: [
    { type: 'do', lines: [1], plain: 'Go to Building C on Thursday 14 January at 9:30 for your scan.' },
    { type: 'do', lines: [2], plain: 'Do not eat for 6 hours before. You can drink water until 8:30.' },
    { type: 'do', lines: [3], plain: 'Do not wear jewellery. Metal spoils the pictures.' },
    { type: 'do', lines: [4], plain: 'If you cannot come, tell them by 11 January. Someone else can then have your place.' },
    { type: 'know', lines: [5], plain: 'Your doctor gets the results within 10 working days.' },
    { type: 'word', word: 'reallocated', means: 'Given to someone else.' },
  ],
  es: [
    { type: 'do', lines: [1], plain: 'Vaya al Edificio C el jueves 14 de enero a las 9:30 para su escáner.' },
    { type: 'do', lines: [2], plain: 'No coma durante las 6 horas anteriores. Puede beber agua hasta las 8:30.' },
    { type: 'do', lines: [3], plain: 'No lleve joyas. El metal estropea las imágenes.' },
    { type: 'do', lines: [4], plain: 'Si no puede ir, avise antes del 11 de enero o ese mismo día. Así otra persona puede usar su cita.' },
    { type: 'know', lines: [5], plain: 'Su médico recibirá los resultados en un máximo de 10 días laborables.' },
    { type: 'word', word: 'reallocated', means: 'Que se da a otra persona.' },
  ],
  hi: [
    { type: 'do', lines: [1], plain: 'अपने स्कैन के लिए गुरुवार, 14 जनवरी को 9:30 बजे बिल्डिंग C में जाएँ।' },
    { type: 'do', lines: [2], plain: 'उससे 6 घंटे पहले से कुछ न खाएँ। 8:30 बजे तक पानी पी सकते हैं।' },
    { type: 'do', lines: [3], plain: 'गहने न पहनें। धातु से तस्वीरें खराब हो जाती हैं।' },
    { type: 'do', lines: [4], plain: 'अगर आप नहीं आ सकते, तो 11 जनवरी तक विभाग को बता दें, ताकि यह समय किसी और को मिल सके।' },
    { type: 'know', lines: [5], plain: 'आपके डॉक्टर को 10 कार्य दिवसों के भीतर नतीजे मिल जाएँगे।' },
    { type: 'word', word: 'reallocated', means: 'किसी और को दे दिया जाना।' },
  ],
};
