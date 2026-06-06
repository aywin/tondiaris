import ChatLayout from "@/components/chat/ChatLayout";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function ConversationPage({ params }: Props) {
  const { id } = await params;
  return <ChatLayout conversationId={id} />;
}
