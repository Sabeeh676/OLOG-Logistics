import type {
  DispatchAssistantPlaybookEntry,
  DispatchAssistantSettings,
} from "@/lib/ops-settings/types";

function entry(
  id: string,
  title: string,
  body: string,
  critical: boolean
): DispatchAssistantPlaybookEntry {
  return { id, title, body, critical, active: true };
}

export const DISPATCH_INTEGRATION_OPTIONS = ["netradyne"] as const;

export function createDefaultDispatchAssistantPlaybook(): DispatchAssistantPlaybookEntry[] {
  return [
    entry(
      "vehicle-accident",
      "Vehicle accident or collision",
      "Stop somewhere safe and turn on hazards. If anyone is injured, call 911 first. Then call dispatch immediately. Do not admit fault. When it's safe, take photos of all vehicles and the scene, and get any police report number.",
      true
    ),
    entry(
      "address-unclear",
      "Apartment / unit / suite number unclear",
      "Check the app notes for the unit. If you still can't find it, call the customer. If the customer does not pick up, you MUST let the phone ring for 12 seconds. Then text the customer asking for the unit number. If no response, call the customer again and let the phone ring for 12 seconds. If you still don't get a response, mark unable to access, skip the stop, and move to the next stop.",
      false
    ),
    entry(
      "business-closed",
      "Business or company is closed",
      "Take a photo of the closed sign or hours, mark the attempt per the app, and bring the package back / redeliver per policy. Let dispatch know if a whole block or building is closed off.",
      false
    ),
    entry(
      "package-not-on-van",
      "Can't find a package on the van",
      "Skip the stop and keep going. Re-check the van at the end of your route; if you find it, go back and deliver. If still missing at end of day, report it at the station.",
      false
    ),
    entry(
      "too-sick-to-drive",
      "Feeling too sick or unsafe to keep driving",
      "Pull over somewhere safe. Call dispatch immediately so we can arrange coverage. Don't keep driving if you feel faint, dizzy, or unwell.",
      true
    ),
    entry(
      "access-code-missing",
      "Gate or building access code missing",
      "Check the delivery notes in the app first. If there's no code, call the customer. If the customer does not pick up, you MUST let the phone ring for 12 seconds. Then text the customer asking for the code. If no response, call the customer again and let the phone ring for 12 seconds. If you still don't get a response, mark unable to access, skip the stop, and move to the next stop.",
      false
    ),
    entry(
      "injured-on-job",
      "Injured on the job (including dog bite)",
      "Stop working. If it's serious or you're bleeding badly, call 911. Otherwise call dispatch right away so we can get you help and document it. Don't keep delivering if you're hurt.",
      true
    ),
    entry(
      "locked-building",
      "Locked building / no callbox answer / can't get in",
      "Try the callbox or buzz the unit and follow any notes in the app. If you still can't get in, call the customer. If the customer does not pick up, you MUST let the phone ring for 12 seconds. Then text the customer asking to be let in or for the entry code. If no response, call the customer again and let the phone ring for 12 seconds. If you still don't get a response, mark unable to access, skip the stop, and move to the next stop.",
      false
    ),
    entry(
      "restroom-break",
      "Need a restroom or short break",
      "That's fine — secure your van and packages first, keep it brief, and let dispatch know so we don't send help thinking you're stuck.",
      false
    ),
    entry(
      "dog-threat",
      "Aggressive or loose dog / animal threat (not yet bitten)",
      "Do not exit the vehicle or approach. Skip the stop and mark it unable to deliver. If you're already out and threatened, retreat to the van. (If you were bitten, follow the injured-on-the-job guidance.)",
      true
    ),
    entry(
      "missort",
      "Package that isn't on your route (missort)",
      "Don't deliver it. If you're right next to it, dispatch may okay a quick drop — but check first. Otherwise bring it back to the station so it can be re-sorted.",
      false
    ),
    entry(
      "personal-safety-threat",
      "Personal-safety threat (robbery, assault, weapon, or being threatened)",
      "Get to a safe place immediately — get in the van, lock the doors, and leave the area if you can. If you're in danger call 911, then call dispatch. Do not confront anyone. Your safety comes before any package.",
      true
    ),
    entry(
      "cant-find-address",
      "Can't find or reach the delivery address",
      "Send the address or a photo of the label/building. The assistant will reply with a Street View picture and a map of the exact location, plus a maps link to navigate. If it still can't be located, call the customer. If the customer does not pick up, you MUST let the phone ring for 12 seconds. Then text the customer asking for directions or where to leave the package. If no response, call the customer again and let the phone ring for 12 seconds before following app policy.",
      false
    ),
    entry(
      "customer-not-home",
      "Customer not home / no answer",
      "Call the customer. If the customer does not pick up, you MUST let the phone ring for 12 seconds. Then text the customer. If no response, call the customer again and let the phone ring for 12 seconds. If you still don't get a response, follow the app for a safe drop location, or mark undeliverable per policy.",
      false
    ),
    entry(
      "damaged-package",
      "Damaged package discovered",
      "Don't deliver a visibly damaged package. Mark it damaged in the delivery app and return it to the station at end of day.",
      false
    ),
    entry(
      "app-scanner-issue",
      "Delivery app or scanner not working (frozen, won't scan, can't log in)",
      "Close and reopen the app; restart the device if needed. If it still won't work or you can't log in, contact dispatch — don't sign in on a broken device, and we'll get you a working one.",
      false
    ),
    entry(
      "low-battery",
      "Phone battery low or device died",
      "Use your power bank or van charger. Let dispatch know your battery percentage; at about 20% we'll get a replacement phone or power bank routed to you so you can finish.",
      false
    ),
    entry(
      "running-behind",
      "Running behind / too many stops / won't finish on time",
      "Do your best and keep delivering. Tell dispatch how many stops or overflow you have left and we'll send a rescue or sweeper to split the route when one's available.",
      false
    ),
    entry(
      "missing-short-scan",
      "Scan shows a package you don't physically have (missing/short)",
      "Don't mark it missing on your own. Contact dispatch first — often a sweeper can bring it or it turns up in another tote. We'll tell you whether to skip it.",
      false
    ),
    entry(
      "severe-weather",
      "Severe weather (tornado, flood, ice, major storm)",
      "Stop delivering immediately. Take cover in a safe location. Call dispatch as soon as you are safe.",
      true
    ),
    entry(
      "redelivery",
      "Stop already shows delivered / needs a redelivery",
      "If the app shows it delivered, follow the app — usually drop it at the address without rescanning. If the customer doesn't answer on a reattempt, call dispatch before leaving.",
      false
    ),
    entry(
      "van-breakdown",
      "Van breakdown or mechanical problem (incl. flat tire)",
      "Pull over somewhere safe and turn on hazards. Describe the problem to dispatch and we'll arrange a rescue or roadside assistance. Don't keep driving on a flat or an overheating engine.",
      false
    ),
    entry(
      "meal-break-policy",
      "Meal break policy",
      "Meal break should be for at least 30 minutes and taken during the window your station sets in HR & staffing. Tell dispatch if you need to pause for your meal.",
      false
    ),
  ];
}

export function createDefaultDispatchAssistant(): DispatchAssistantSettings {
  return {
    aiAssistantEnabled: false,
    dispatchPhoneByStationCode: {},
    chatRetentionDays: 365,
    playbook: createDefaultDispatchAssistantPlaybook(),
    messageTemplates: [],
    driverIdMappings: [],
  };
}