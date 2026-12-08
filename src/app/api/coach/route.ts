import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { authorize } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { CoachPlanSchema, describeVisit, fallbackPlan, type CoachRequest, type CoachResponse } from "@/lib/coach";

/**
 * AI coaching assistant.
 * Runs on the server, so the API key never reaches the browser.
 * Credentials: ANTHROPIC_API_KEY in .env.local (or an `ant auth login` profile locally).
 * If there are no credentials, the call fails, or the model declines, it returns
 * rule-based suggestions instead, so the demo never breaks.
 */

const SYSTEM_PROMPT = `You are a sales coaching assistant for a district sales manager at a Canadian pharmaceutical and medical device commercial partner.
After each field visit (a day the manager spends with one sales representative), you turn the manager's ratings and notes into a short coaching plan.

Guidelines:
- Focus on the lowest-rated skills and anything the notes flag; acknowledge genuine strengths and improvements since the previous visit.
- Action items must be specific, practical and achievable within 4–6 weeks (the time until the next field visit), written as instructions to the rep.
- Do not repeat open action items that are already in progress unless the ratings show they still need work.
- Keep all promotional advice compliant: only approved claims and materials, never off-label suggestions.
- The follow-up message is from the manager to the rep: warm, encouraging, professional, under 120 words, signed off without a name.
- Use Canadian English spelling.`;

export async function POST(request: Request) {
  // Only managers record visits, so only they get coaching suggestions.
  const auth = await authorize((u) => can(u, "createVisit"));
  if ("response" in auth) return auth.response;

  let body: CoachRequest;
  try {
    body = (await request.json()) as CoachRequest;
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  try {
    const client = new Anthropic();
    const response = await client.beta.messages.parse(
      {
        model: "claude-opus-5-5",
        max_tokens: 4000,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: `Create a coaching plan for this field visit.\n\n${describeVisit(body)}` }],
        output_config: { effort: "low", format: betaZodOutputFormat(CoachPlanSchema) },
        // If the main model declines, the API retries on a fallback model in the same call.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      // Keep the demo snappy: fail fast to the rule-based plan instead of waiting.
      { timeout: 30_000, maxRetries: 1 },
    );

    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return Response.json(fallbackPlan(body));
    }
    const plan: CoachResponse = { ...response.parsed_output, actions: response.parsed_output.actions.slice(0, 3), source: "claude" };
    return Response.json(plan);
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      console.warn("[coach] No valid Anthropic credentials; using rule-based suggestions.");
    } else if (error instanceof Anthropic.APIError) {
      console.warn(`[coach] Anthropic API error ${error.status}; using rule-based suggestions.`);
    } else {
      console.warn("[coach] Claude unavailable; using rule-based suggestions.", error instanceof Error ? error.message : error);
    }
    return Response.json(fallbackPlan(body));
  }
}
