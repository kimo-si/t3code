import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as HostProcess from "@t3tools/shared/HostProcess";

const GrokCredentials = Schema.Record(
  Schema.String,
  Schema.Struct({
    auth_mode: Schema.optional(Schema.String),
    email: Schema.optional(Schema.String),
  }),
);
const decodeCredentials = Schema.decodeEffect(Schema.fromJsonString(GrokCredentials));

export const readGrokAccountEmail = Effect.fn("readGrokAccountEmail")(
  function* (environment: NodeJS.ProcessEnv) {
    // T3's ACP adapter explicitly selects API-key auth when this variable is set.
    if (environment.XAI_API_KEY?.trim()) return undefined;
    // Alternate auth deployments can select another scope or account from the same file.
    if (
      [
        "GROK_OIDC_ISSUER",
        "GROK_OIDC_CLIENT_ID",
        "GROK_OAUTH2_ISSUER",
        "GROK_OAUTH2_CLIENT_ID",
        "GROK_OAUTH2_PRINCIPAL_TYPE",
        "GROK_OAUTH2_PRINCIPAL_ID",
        "GROK_AUTH_PROVIDER_COMMAND",
        "GROK_LOCAL_AUTH",
        "GROK_CLI_CHAT_PROXY_BASE_URL",
        "GROK_MODELS_BASE_URL",
        "GROK_CONFIG",
        "GROK_CONFIG_PATH",
      ].some((name) => environment[name]?.trim())
    ) {
      return undefined;
    }
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const home =
      environment.GROK_HOME?.trim() ||
      path.join(
        environment.HOME || environment.USERPROFILE || (yield* HostProcess.HomeDirectory),
        ".grok",
      );
    for (const configPath of [
      path.join(home, "config.toml"),
      path.join(home, "managed_config.toml"),
      path.join(home, "requirements.toml"),
      "/etc/grok/managed_config.toml",
      "/etc/grok/requirements.toml",
    ]) {
      const config = yield* fs.readFileString(configPath).pipe(
        Effect.catchTags({
          PlatformError: (error) =>
            error.reason._tag === "NotFound" ? Effect.succeed("") : Effect.fail(error),
        }),
      );
      // These sections can change the selected account or endpoint. Leave custom deployments to the CLI.
      if (/^\s*(?:\[\[?\s*)?["']?(?:auth|grok_com_config|endpoints)["']?\s*[.\]=]/m.test(config)) {
        return undefined;
      }
    }
    const contents =
      environment.GROK_AUTH?.trim() ||
      (yield* fs.readFileString(path.join(home, "auth.json")).pipe(
        Effect.catchTags({
          PlatformError: (error) =>
            error.reason._tag === "NotFound" ? Effect.succeed("{}") : Effect.fail(error),
        }),
      ));
    const credentials = yield* decodeCredentials(contents);
    // Never pick an arbitrary account from other deployments stored in the same file.
    const credential =
      credentials["https://auth.x.ai::b1a00492-073a-47ea-816f-4c329264a828"] ??
      credentials["https://accounts.x.ai/sign-in"];
    return credential?.auth_mode === "api_key" ? undefined : credential?.email?.trim() || undefined;
  },
  Effect.timeout("10 seconds"),
  Effect.orElseSucceed(() => undefined),
);
