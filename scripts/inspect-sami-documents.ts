import { prisma } from "../src/lib/prisma";

async function main() {
  const tenants = await prisma.tenant.findMany({
    where: { isActive: true },
    select: { id: true, name: true, slug: true },
  });
  console.log("Tenants:", tenants);

  for (const tenant of tenants) {
    const sami = await prisma.employee.findFirst({
      where: {
        tenantId: tenant.id,
        OR: [
          { firstName: { contains: "Sami", mode: "insensitive" } },
          { email: { contains: "sami", mode: "insensitive" } },
        ],
      },
      include: {
        onboardingItems: {
          include: {
            requirement: { select: { title: true, requiresUpload: true } },
            document: {
              select: {
                id: true,
                title: true,
                reviewStatus: true,
                reviewedAt: true,
                uploadedByUserId: true,
              },
            },
          },
        },
        documents: {
          include: {
            uploadedBy: { select: { email: true, role: true } },
          },
        },
      },
    });

    if (!sami) continue;

    console.log(`\n=== ${tenant.name} (${tenant.slug}) ===`);
    console.log("Employee:", sami.firstName, sami.lastName, sami.email, "userId:", sami.userId);
    console.log("Onboarding status:", sami.onboardingStatus);
    console.log("Vault documents:", sami.documents.length);
    for (const doc of sami.documents) {
      console.log("  doc:", doc.title, doc.reviewStatus, "by", doc.uploadedBy.email);
    }
    console.log("Onboarding items:");
    for (const item of sami.onboardingItems) {
      console.log("  ", item.requirement.title, item.status, item.document?.title ?? "no doc", item.document?.reviewStatus);
    }
  }

  const allDocs = await prisma.employeeDocument.count();
  console.log("\nTotal employee_documents in DB:", allDocs);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
