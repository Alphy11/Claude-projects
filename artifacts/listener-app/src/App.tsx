import { Route, Switch } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SettingsProvider } from "./modules/settings";
import { ListenPage } from "./pages/listen";
import { SetupPage } from "./pages/setup";
import { TestSettingsPage } from "./pages/test/test-settings";
import { TestRecordingPage } from "./pages/test/test-recording";
import { TestTranscriberPage } from "./pages/test/test-transcriber";
import { TestStorePage } from "./pages/test/test-store";
import { TestTranscriptionPage } from "./pages/test/test-transcription";
import { TestTtsPage } from "./pages/test/test-tts";
import { TestConversationPlaybackPage } from "./pages/test/test-conversation-playback";

const queryClient = new QueryClient();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <Switch>
          <Route path="/" component={ListenPage} />
          <Route path="/setup" component={SetupPage} />
          <Route path="/test/settings" component={TestSettingsPage} />
          <Route path="/test/recording" component={TestRecordingPage} />
          <Route path="/test/transcriber" component={TestTranscriberPage} />
          <Route path="/test/store" component={TestStorePage} />
          <Route path="/test/transcription" component={TestTranscriptionPage} />
          <Route path="/test/tts" component={TestTtsPage} />
          <Route path="/test/conversation-playback" component={TestConversationPlaybackPage} />
          <Route>
            <div className="p-8 text-center text-slate-400">Not found</div>
          </Route>
        </Switch>
      </SettingsProvider>
    </QueryClientProvider>
  );
}

export default App;
