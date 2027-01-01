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

/** A made-up lease, also simplified by hand. */
export const SAMPLE_LEASE = `This lease is between Ms Okafor (the Landlord) and you (the Tenant) for Flat 4.
The Tenant shall pay rent of $1,200 on the first day of each month.
The Tenant shall pay a deposit of $2,400 no later than 25 January 2027.
Payments received after the 5th of the month are subject to a late fee of $75.
The Tenant shall not sublet the flat or any part thereof.
The Landlord shall repair any fault with the heating within 7 days of being notified.
The Landlord shall return the deposit within 30 days, less the cost of any damage.
This lease renews automatically for 12 months.
To terminate this lease, the Tenant shall give 60 days written notice.`;
export const SAMPLE_LEASE_PLAIN: Record<string, unknown[]> = {
  en: [
    { type: 'know', lines: [1], plain: 'This is the contract for Flat 4. Ms Okafor is the owner. You are the one who rents it.' },
    { type: 'do', lines: [2], plain: 'Pay $1,200 rent on the first day of every month.' },
    { type: 'do', lines: [3], plain: 'Pay a deposit of $2,400 by 25 January 2027.' },
    { type: 'know', lines: [4], plain: 'If your money arrives after the 5th of the month, you pay $75 extra.' },
    { type: 'do', lines: [5], plain: 'Do not rent the flat, or a room in it, to anyone else.' },
    { type: 'know', lines: [6], plain: 'If the heating breaks, tell the owner. She must fix it within 7 days.' },
    { type: 'know', lines: [7], plain: 'You get the deposit back within 30 days. She may keep what it costs to fix damage.' },
    { type: 'know', lines: [8], plain: 'If nobody stops it, the contract goes on for 12 more months.' },
    { type: 'do', lines: [9], plain: 'If you want to leave, say so in writing 60 days before.' },
    { type: 'word', word: 'sublet', means: 'To rent a place you rent yourself to somebody else.' },
  ],
  es: [
    { type: 'know', lines: [1], plain: 'Este es el contrato del piso 4. La señora Okafor es la dueña. Usted es quien lo alquila.' },
    { type: 'do', lines: [2], plain: 'Pague $1,200 de alquiler el primer día de cada mes.' },
    { type: 'do', lines: [3], plain: 'Pague un depósito de $2,400 antes del 25 de enero de 2027 o ese mismo día.' },
    { type: 'know', lines: [4], plain: 'Si su dinero llega después del día 5 del mes, paga $75 más.' },
    { type: 'do', lines: [5], plain: 'No alquile el piso, ni una habitación, a otra persona.' },
    { type: 'know', lines: [6], plain: 'Si se rompe la calefacción, avise a la dueña. Ella debe arreglarla en 7 días.' },
    { type: 'know', lines: [7], plain: 'Le devuelven el depósito en 30 días. La dueña puede quedarse con lo que cueste reparar los daños.' },
    { type: 'know', lines: [8], plain: 'Si nadie lo para, el contrato sigue 12 meses más.' },
    { type: 'do', lines: [9], plain: 'Si quiere irse, avise por escrito 60 días antes.' },
    { type: 'word', word: 'sublet', means: 'Alquilar a otra persona un lugar que usted ya alquila.' },
  ],
};
