import { useRouter } from "expo-router";
import { useState } from "react";
import { Linking, Platform } from "react-native";
import { SUPPORT_EMAIL } from "@/links/legal-links";
import { copy } from "@/locales";
import { DockedBody } from "@/profile/bottom-dock";
import { HelpQuestionRow } from "@/profile/help-question";
import { helpContact, helpQuestions } from "@/profile/help-view-model";
import { ProfileScroll } from "@/profile/profile-scroll";
import { SectionHeading } from "@/profile/section";
import { Button, DrillHeader, Screen, Text } from "@/ui";

export default function HelpScreen() {
  const router = useRouter();
  const questions = helpQuestions(Platform.OS);
  const contact = helpContact(SUPPORT_EMAIL);
  const [open, setOpen] = useState<string | null>(questions[0]?.id ?? null);
  const text = copy.settings.help;

  return (
    <Screen testID="profile-help">
      <DrillHeader title={text.title} backLabel={copy.profile.back} onBack={() => router.back()} />
      <DockedBody
        dock={
          contact.length > 0 ? (
            <>
              <Text variant="heading">{text.notFound}</Text>
              {contact.map((action) => (
                <Button
                  key={action.id}
                  variant={action.variant}
                  label={action.label}
                  onPress={() => void Linking.openURL(action.url)}
                />
              ))}
            </>
          ) : null
        }
      >
        <ProfileScroll>
          <SectionHeading title={text.shortAnswers} />
          {questions.map((item) => (
            <HelpQuestionRow
              key={item.id}
              question={item.question}
              answer={item.answer}
              open={open === item.id}
              onToggle={() => setOpen((current) => (current === item.id ? null : item.id))}
              testID={`help-${item.id}`}
            />
          ))}
        </ProfileScroll>
      </DockedBody>
    </Screen>
  );
}
