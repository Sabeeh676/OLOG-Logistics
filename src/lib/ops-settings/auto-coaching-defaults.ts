import type { AutoCoachingTypeRecord } from "@/lib/ops-settings/types";

function typeRecord(
  partial: Omit<AutoCoachingTypeRecord, "builtIn" | "archived" | "automaticEnabled" | "manualEnabled"> & {
    bottomN: number;
  }
): AutoCoachingTypeRecord {
  return {
    ...partial,
    builtIn: true,
    archived: false,
    automaticEnabled: true,
    manualEnabled: true,
    severityLabel: partial.severityLabel ?? "Written Warning",
  };
}

export function createDefaultAutoCoachingTypes(): AutoCoachingTypeRecord[] {
  return [
    typeRecord({
      id: "customer-feedback",
      name: "Customer Feedback",
      severityLabel: "Written Warning",
      bottomN: 10,
      subjectTemplate: "{{week_label}} - Customer feedback coaching",
      availableTags: [
        "employee_name",
        "week_label",
        "company_name",
        "total_complaints",
        "mishandled",
        "unprofessional",
        "wrong_instructions",
        "wrong_address",
        "never_received",
        "wrong_item",
      ],
      bodyTemplate: `Hi {{employee_name}},

At {{company_name}}, we aim to deliver all packages to Amazon customers with care while ensuring 100% delivery success. We want to ensure 100% customer satisfaction which is crucial for our success.

For week {{week_label}}, you were one of our bottom performers. Customers reported negative feedback for your deliveries in the following categories:

Did not follow instructions - {{wrong_instructions}}
Delivered to wrong address - {{wrong_address}}
Never received delivery - {{never_received}}
DA mishandled package - {{mishandled}}
DA was unprofessional - {{unprofessional}}`,
    }),
    typeRecord({
      id: "delivery-success-behaviors",
      name: "Delivery Success Behaviors",
      severityLabel: "Written Warning",
      bottomN: 45,
      subjectTemplate: "{{week_label}} - Delivery success behaviors coaching",
      availableTags: [
        "employee_name",
        "week_label",
        "company_name",
        "total_dsb_count",
        "simultaneous_deliveries",
        "delivered_over_50m",
        "incorrect_scan_attended",
        "incorrect_scan_unattended",
        "no_pod",
        "scanned_not_delivered",
      ],
      bodyTemplate: `Hi {{employee_name}},

Amazon has identified delivery success behaviors that every driver must follow. At {{company_name}} these behaviors are 100% in your control and include:

1. Scanning and delivering the package within 150 feet of the delivery point.
2. Not marking delivered to customer when the package is left unsecured.
3. Taking a picture that clearly shows the package at the delivery location.
4. Making sure not to group stops or deliver multiple packages in one trip incorrectly.

Unfortunately for week {{week_label}} you had {{total_dsb_count}} DSB violations. Please review your deliveries and correct these behaviors immediately.`,
    }),
    typeRecord({
      id: "concessions",
      name: "Concessions",
      severityLabel: "Written Warning",
      bottomN: 10,
      subjectTemplate: "{{week_label}} - Concessions coaching",
      availableTags: ["employee_name", "week_label", "company_name", "total_concessions"],
      bodyTemplate: `Hi {{employee_name}},

At {{company_name}}, we aim to deliver all packages to Amazon customers with care and ensuring 100% delivery success. A concession is when you mark a package as delivered and the customer calls Amazon to say that they did not receive the package. Concessions cause a loss to the company.

Last week you had {{total_concessions}} concessions. To put this in perspective, our top drivers (more than 50%) usually have two or less concessions each week.

Please make sure you deliver the packages to the customer's preferred location. Try to hide the packages as best as possible. We want to ensure that you are successful. If you are facing any barriers to success, please let us know.`,
    }),
    typeRecord({
      id: "pictures-pod",
      name: "Pictures / POD",
      severityLabel: "Written Warning",
      bottomN: 5,
      subjectTemplate: "{{week_label}} - Picture quality coaching",
      availableTags: [
        "employee_name",
        "week_label",
        "company_name",
        "opportunities",
        "rejects",
        "reject_rate_pct",
        "blurry_photo",
        "human_in_picture",
        "no_package_detected",
        "package_in_car",
        "package_in_hand",
        "not_clearly_visible",
        "package_too_close",
        "photo_too_dark",
      ],
      bodyTemplate: `Hi {{employee_name}},

At {{company_name}} we want to make sure we deliver all packages with care and take clear proof-of-delivery photos.

For {{week_label}}, you had {{rejects}} pictures that were rejected. Common reasons include:

Blurry photo - {{blurry_photo}}
Human in picture - {{human_in_picture}}
No package detected - {{no_package_detected}}
Package in car - {{package_in_car}}
Package in hand - {{package_in_hand}}
Not clearly visible - {{not_clearly_visible}}
Package too close - {{package_too_close}}
Photo too dark - {{photo_too_dark}}

Please take clear photos that show the package at the delivery location.`,
    }),
    typeRecord({
      id: "delivery-completion-rate",
      name: "Delivery Completion Rate",
      severityLabel: "Written Warning",
      bottomN: 10,
      subjectTemplate: "{{week_label}} - Delivery completion rate coaching",
      availableTags: [
        "employee_name",
        "week_label",
        "company_name",
        "dcr_impacting_count",
        "total_rts_events",
        "rts_breakdown",
      ],
      bodyTemplate: `Hi {{employee_name}},

We want our drivers to be Fantastic every week. Delivery Completion Rate is a key metric Amazon uses to measure success.

Every package you bring back to the station counts against this metric unless you complete all required contact steps:

1. You must call the customer.
2. Leave a voicemail for at least 12 seconds.
3. Call the customer again.
4. Reattempt delivery later when appropriate.

In week {{week_label}}, you brought back {{dcr_impacting_count}} packages. Please speak to dispatch if you need support completing these steps.`,
    }),
    typeRecord({
      id: "delivery-completion-dpmo",
      name: "Delivery Completion DPMO",
      severityLabel: "Written Warning",
      bottomN: 10,
      subjectTemplate: "{{week_label}} - Delivery completion DPMO coaching",
      availableTags: [
        "employee_name",
        "week_label",
        "company_name",
        "dc_dpmo_value",
        "total_rts_events",
        "rts_breakdown",
      ],
      bodyTemplate: `Hi {{employee_name}},

We want our drivers to be Fantastic every week. Every package you bring back to the station counts as a defect against Delivery Completion DPMO unless you follow all required actions:

1. You must call the customer.
2. Leave a voicemail for at least 12 seconds.
3. Call the customer again.
4. Reattempt delivery later when appropriate.

In week {{week_label}}, your Delivery Completion DPMO was {{dc_dpmo_value}}. Please correct these behaviors urgently.`,
    }),
    typeRecord({
      id: "netradyne-safety",
      name: "Netradyne Safety",
      severityLabel: "Written Warning",
      bottomN: 50,
      subjectTemplate: "{{week_label}} - Safe driving coaching",
      availableTags: [
        "employee_name",
        "week_label",
        "company_name",
        "scorecard_impacting",
        "following_distance",
        "distraction",
        "sign_signal",
        "speeding",
        "seatbelt",
        "other_events",
      ],
      bodyTemplate: `Hi {{employee_name}},

As you are aware, safety is our number one priority. This includes your safety, the safety of the communities that we deliver in and the safety of those around you. We use Netradyne to monitor safety related issues.

For week {{week_label}}, you were one of our bottom performers. Netradyne highlighted that you had the following issues:

Stop sign violations: {{sign_signal}}
Distractions: {{distraction}}
Following distance: {{following_distance}}
Speeding violations: {{speeding}}
Seat belt violations: {{seatbelt}}`,
    }),
    typeRecord({
      id: "overall-performance",
      name: "Overall Performance",
      severityLabel: "Written Warning",
      bottomN: 10,
      subjectTemplate: "{{week_label}} - Weekly performance coaching",
      availableTags: [
        "employee_name",
        "week_label",
        "company_name",
        "overall_score",
        "overall_standing",
        "fico_score",
        "fico_tier",
        "dcr",
        "dcr_tier",
        "dsb",
        "dsb_tier",
        "pod",
        "pod_tier",
        "speeding_rate",
        "speeding_tier",
        "distraction_rate",
        "distraction_tier",
        "following_distance_rate",
        "following_distance_tier",
      ],
      bodyTemplate: `Hi {{employee_name}},

In week {{week_label}}, you were one of the bottom performers. Here is your scorecard for the week. Please review areas that impacted your performance and please rectify these urgently as these have a negative impact on overall company performance.

Overall performance: {{overall_standing}}
Delivery completion rate: {{dcr_tier}}
Delivery success behaviors: {{dsb_tier}}
Picture quality: {{pod_tier}}`,
    }),
  ];
}

export function createDefaultAutoCoaching(): {
  ccEmails: string;
  types: AutoCoachingTypeRecord[];
} {
  return {
    ccEmails: "",
    types: createDefaultAutoCoachingTypes(),
  };
}