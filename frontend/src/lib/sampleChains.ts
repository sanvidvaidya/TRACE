import { Step } from './follow';

/** Made-up messages, each retold by people who meant well. */
export const CHAINS: Record<string, { name: string; steps: Step[] }> = {
  hospital: { name: 'At the hospital', steps: [
    { who: 'Surgeon', text: 'Do not stop the blood thinner before the operation. Take 5 mg twice a day. Come back in 2 weeks, or sooner if the wound bleeds.' },
    { who: 'Nurse', text: 'Do not stop the blood thinner before the operation. Take 5 mg daily. Come back in 2 weeks if the wound bleeds.' },
    { who: 'Daughter', text: 'Stop the blood thinner before the operation. Take 5 mg daily. Come back in 2 weeks if the wound bleeds.' },
  ] },
  work: { name: 'At work', steps: [
    { who: 'CEO', text: 'We may launch the new search to ten customers on Monday 18 January. Do not announce it yet.' },
    { who: 'Product head', text: 'We launch the new search to ten customers on Monday 18 January. Do not announce it yet.' },
    { who: 'Engineer', text: 'We launch the new search to all customers on Monday 18 January.' },
  ] },
  news: { name: 'In the news', steps: [
    { who: 'Study', text: 'In a study of 40 people, coffee may lower the risk of headaches by up to 5%.' },
    { who: 'Press release', text: 'In a study of 40 people, coffee lowers the risk of headaches by up to 5%.' },
    { who: 'Headline', text: 'Coffee lowers the risk of headaches by 50%.' },
  ] },
};
