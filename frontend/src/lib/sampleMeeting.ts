/** A made-up meeting. The answers were written by hand, so opening it needs no AI and sends nothing. */
export const SAMPLE_TRANSCRIPT = `WEBVTT

1
00:00:03.000 --> 00:00:12.000
Priya (Line manager): Morning everyone. Three things today: when alerts go out, who approves the emails, and the launch.

2
00:04:12.000 --> 00:04:19.000
Priya (Line manager): Alerts must go out within 24 hours of a risk score changing.

3
00:04:31.000 --> 00:04:36.000
Tom (Engineering): So we build it in real-time, got it.

4
00:04:38.000 --> 00:04:42.000
Dana (Sales): Within a day works for my team.

5
00:04:50.000 --> 00:04:55.000
Luis (Finance): Good, so it lands in the month-end report.

6
00:05:02.000 --> 00:05:05.000
Nora (Legal): 24 hours, noted.

7
00:05:20.000 --> 00:05:24.000
Mei (Design): A day is fine for the screens.

8
00:11:05.000 --> 00:11:12.000
Priya (Line manager): Next. A person must approve every email before it goes to a customer.

9
00:11:20.000 --> 00:11:24.000
Tom (Engineering): I will add an approve button then.

10
00:12:02.000 --> 00:12:07.000
Dana (Sales): Great, so the email goes out by itself.

11
00:12:15.000 --> 00:12:19.000
Arjun (Support): And who approves them at weekends?

12
00:12:30.000 --> 00:12:33.000
Nora (Legal): Good, a person must see each one.

13
00:18:40.000 --> 00:18:47.000
Priya (Line manager): Last one. We launch on 3 March with ten customers.

14
00:18:52.000 --> 00:18:56.000
Tom (Engineering): Third of March, ten accounts. Fine.

15
00:19:06.000 --> 00:19:11.000
Dana (Sales): Good, I have told all my customers March.

16
00:19:15.000 --> 00:19:17.000
Arjun (Support): Ten, got it.

17
00:19:24.000 --> 00:19:28.000
Luis (Finance): I have budgeted for twenty.

18
00:21:10.000 --> 00:21:15.000
Priya (Line manager): And someone should write the notice to customers. Thanks all.
`;

const answer = (type: string, id: number, who: string, line: number, quote = '', heard = '') => ({ type, id, who, line, quote, heard });

export const SAMPLE_ANSWER = [
  { type: 'decision', id: 1, line: 2, quote: 'Alerts must go out within 24 hours', text: 'Alerts must go out within 24 hours of a risk score changing.' },
  answer('different', 1, 'Tom', 3, 'So we build it in real-time', 'In real-time'),
  answer('agree', 1, 'Dana', 4, 'Within a day works'),
  answer('different', 1, 'Luis', 5, 'it lands in the month-end report', 'By month end'),
  answer('agree', 1, 'Nora', 6, '24 hours, noted'),
  answer('agree', 1, 'Mei', 7, 'A day is fine'),
  { type: 'decision', id: 2, line: 8, quote: 'A person must approve every email', text: 'A person must approve every email before it goes to a customer.' },
  answer('agree', 2, 'Tom', 9, 'I will add an approve button'),
  answer('different', 2, 'Dana', 10, 'the email goes out by itself', 'It sends by itself'),
  answer('question', 2, 'Arjun', 11, 'who approves them at weekends?', 'Who approves at weekends?'),
  answer('agree', 2, 'Nora', 12, 'a person must see each one'),
  { type: 'decision', id: 3, line: 13, quote: 'We launch on 3 March with ten customers', text: 'The launch must be on 3 March, with ten customers.' },
  answer('agree', 3, 'Tom', 14, 'Third of March, ten accounts'),
  answer('different', 3, 'Dana', 15, 'I have told all my customers March', 'Everyone in March'),
  answer('agree', 3, 'Arjun', 16, 'Ten, got it'),
  answer('different', 3, 'Luis', 17, 'I have budgeted for twenty', 'Twenty customers'),
  { type: 'task', line: 18, quote: 'someone should write the notice to customers', text: 'Write the notice to customers', owner: '' },
];
