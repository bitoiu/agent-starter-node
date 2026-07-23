import { ServerOptions, cli, defineAgent, inference, voice } from '@livekit/agents';
import { audioEnhancement } from '@livekit/plugins-ai-coustics';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { createAgent } from './agent.ts';

// Load environment variables from a local file.
// Make sure to set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET
// when running locally or self-hosting your agent server.
dotenv.config({ path: '.env.local' });

export default defineAgent({
  entry: async (ctx) => {
    // Set up a voice AI pipeline using OpenAI, Cartesia, Deepgram, and the LiveKit turn detector.
    //
    // The options below are annotated with the SDK's built-in defaults so you can see what's
    // tunable. Values shown are the defaults (verified against @livekit/agents 1.5.2) — you can
    // delete any you don't need to change and the SDK will fall back to these same values.
    const session = new voice.AgentSession({
      // Speech-to-text (STT) is your agent's ears, turning the user's speech into text that the LLM can understand
      // See all available models at https://docs.livekit.io/agents/models/stt/
      stt: new inference.STT({
        model: 'deepgram/nova-3',
        language: 'multi',
      }),

      // Text-to-speech (TTS) is your agent's voice, turning the LLM's text into speech that the user can hear
      // See all available models as well as voice selections at https://docs.livekit.io/agents/models/tts/
      tts: new inference.TTS({
        model: 'cartesia/sonic-3',
        voice: '9626c31c-bec5-4cca-baa8-f8ba9e84c8bc',
      }),

      // Voice Activity Detection. When omitted, AgentSession auto-provisions a bundled
      // `inference.VAD({ model: 'silero' })`. Pass `null` to opt out entirely.
      // vad: new inference.VAD({ model: 'silero' }),

      turnHandling: {
        // Turn detection determines when the user is speaking and when the agent should respond.
        // The LiveKit audio turn detector is a multimodal model that encodes the user's audio
        // directly to predict end of turn. It's built into the SDK (no extra plugin) and
        // AgentSession supplies the required VAD automatically.
        // See more at https://docs.livekit.io/agents/logic/turns/turn-detector/
        turnDetection: new inference.TurnDetector({
          // version: 'v1' (full cloud model) or 'v1-mini' (local). Omitted = auto-select.
          // unlikelyThreshold: number | per-language map. Higher = more patient. Omitted = calibrated defaults.
        }),

        // How long to wait after speech before committing the user's turn (milliseconds).
        // NOTE: the base SDK defaults are minDelay 500 / maxDelay 3000, but when an audio turn
        // detector is active the session uses tighter defaults (shown here).
        endpointing: {
          mode: 'dynamic', // 'fixed' | 'dynamic'
          // minDelay: 300,
          // maxDelay: 2500,
          alpha: 0.9, // only used when mode is 'dynamic'
        },

        // What happens when the user speaks while the agent is talking.
        interruption: {
          enabled: true,
          mode: undefined, // 'adaptive' | 'vad' | undefined (auto-detect)
          discardAudioIfUninterruptible: true,
          minDuration: 500, // ms of speech required to count as an interruption
          minWords: 0, // only used when STT is enabled
          falseInterruptionTimeout: 2000, // ms; resume if the "interruption" turns out to be silence
          resumeFalseInterruption: true,
          backchannelBoundary: [1000, 1000], // ms [start, end] where backchannels are suppressed
        },

        // Let the LLM (and optionally TTS) start generating a response before the turn is confirmed.
        preemptiveGeneration: {
          enabled: true,
          preemptiveTts: false, // when false, only the LLM runs preemptively
          maxSpeechDuration: 10000, // ms; skip preemption for utterances longer than this
          maxRetries: 3, // preemptive attempts per user turn
        },

        // Trip when a user talks too long without the agent responding. Disabled by default.
        userTurnLimit: {
          maxWords: null,
          maxDuration: null, // ms
        },
      },

      // Maximum consecutive tool calls the LLM may chain in a single turn.
      maxToolSteps: 5,

      // Mark the user "away" after this many seconds of mutual silence. `null` disables.
      userAwayTimeout: 15,

      // Acoustic Echo Cancellation warmup (ms) during which audio interruptions are suppressed. `null` disables.
      aecWarmupDuration: 3000,

      // TTS stream stall timeouts (ms) before the stream is force-closed with a warning.
      ttsReadIdleTimeout: 10000,
      forwardAudioIdleTimeout: 10000,

      // Use TTS-aligned word timings for the output transcript.
      useTtsAlignedTranscript: true,

      // Transforms applied to text before it reaches the TTS. Pass `null` to disable.
      ttsTextTransforms: ['filter_markdown', 'filter_emoji'],
    });

    // Start the session, which initializes the voice pipeline and warms up the models
    await session.start({
      agent: createAgent(ctx),
      room: ctx.room,
      inputOptions: {
        // ai-coustics QUAIL audio enhancement for noise cancellation
        // Works for both WebRTC and telephony (SIP) participants
        noiseCancellation: audioEnhancement({ model: 'quailVfS' }),
      },
    });

    // // Add a virtual avatar to the session, if desired
    // // For other providers, see https://docs.livekit.io/agents/models/avatar/
    // const avatar = new anam.AvatarSession({
    //   personaConfig: {
    //     name: '...',
    //     avatarId: '...', // See https://docs.livekit.io/agents/models/avatar/plugins/anam
    //   },
    // });
    // // Start the avatar and wait for it to join
    // await avatar.start(session, ctx.room);

    // Join the room and connect to the user
    await ctx.connect();

    // Greet the customer on joining
    session.generateReply({
      instructions: 'Greet the customer with exactly: "Welcome to McDonald\'s, how can I help you?"',
    });
  },
});

// Run the agent server
cli.runApp(
  new ServerOptions({
    agent: fileURLToPath(import.meta.url),
    agentName: "McDonald's Kiosk"
  }),
);
