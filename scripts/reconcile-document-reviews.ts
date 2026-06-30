import { listHrReviewQueue } from "../src/lib/hr/reconcile-document-reviews";
import { prisma } from "../src/lib/prisma";

async function main() {
  const tenant = await prisma.tenant.findFirst({
    where: { slug: "olog-logistics-1" },
    select: { id: true, name: true },
  });

  if (!tenant) {
    console.log("Tenant not found");
    return;
  }

  const queue = await listHrReviewQueue(tenant.id);
  console.log(`Queue for ${tenant.name}:`, queue.length);
  for (const item of queue) {
    console.log(` - [${item.kind}] ${item.title} / ${item.employeeName}: ${item.subtitle}`);
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
