import type { Metadata } from 'next';
import OutageReplay from './OutageReplay';

export const metadata: Metadata = {
  title: 'What if a server goes offline? · Splitter',
  description: 'Follow a public reply through a crash, a restart and a lost acknowledgement in a 72-second illustrated walkthrough.',
};

export default function OutagePage() {
  return <OutageReplay/>;
}
