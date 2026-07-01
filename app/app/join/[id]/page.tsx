import { JoinSession } from './_components/join-session';

export default function JoinPage({ params }: { params: { id: string } }) {
  return <JoinSession sessionId={params?.id ?? ''} />;
}
