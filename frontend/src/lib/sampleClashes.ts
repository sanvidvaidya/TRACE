/** A made-up week. The answers were written by hand, so opening it needs no AI and sends nothing. */
export const SAMPLE_TALKS = [
  { label: 'Leadership call', said: '2027-01-04', text: `Anita (CEO): Morning. Sam, I need the investor demo working by Tuesday.
Sam (Engineer): Ok, noted.
Anita (CEO): Priya, we launch to ten customers on Thursday.
Priya (Designer): Ten, got it.` },
  { label: 'Team chat', said: '2027-01-04', text: `Ravi (CTO): Sam, can we make search smarter by Tuesday?
Anita (CEO): Omar, tell every customer we launch on Thursday.
Omar (Sales): On it.` },
  { label: 'Planning call', said: '2027-01-04', text: `Lena (Product head): Sam, the new sign-up page goes out Tuesday.
Sam (Engineer): Right.
Lena (Product head): Priya, new icons by Friday please.` },
  { label: 'Stand-up', said: '2027-01-06', text: `Lena (Product head): Priya, the new icons can wait until Monday.
Omar (Sales): Fine with me.` },
];
export const SAMPLE_REQUESTS = [
  { type: 'request', id: 1, line: 1, quote: 'I need the investor demo working by Tuesday', to: 'Sam', what: 'Investor demo', when: 'by Tuesday', unclear: '' },
  { type: 'request', id: 2, line: 3, quote: 'we launch to ten customers on Thursday', to: 'Priya', what: 'Launch', when: 'on Thursday', unclear: '' },
  { type: 'request', id: 3, line: 5, quote: 'can we make search smarter by Tuesday?', to: 'Sam', what: 'Search', when: 'by Tuesday', unclear: 'smarter' },
  { type: 'request', id: 4, line: 6, quote: 'tell every customer we launch on Thursday', to: 'Omar', what: 'Launch', when: 'on Thursday', unclear: '' },
  { type: 'request', id: 5, line: 8, quote: 'the new sign-up page goes out Tuesday', to: 'Sam', what: 'Sign-up page', when: 'Tuesday', unclear: '' },
  { type: 'request', id: 6, line: 10, quote: 'new icons by Friday please', to: 'Priya', what: 'New icons', when: 'by Friday', unclear: '' },
  { type: 'request', id: 7, line: 11, quote: 'the new icons can wait until Monday', to: 'Priya', what: 'New icons', when: 'until Monday', unclear: '' },
  { type: 'differs', about: 'who gets the launch', ids: [2, 4], says: ['Ten customers', 'Every customer'] },
];
