'use client';

import { CreateOrganization, OrganizationSwitcher, PricingTable, useAuth } from '@clerk/nextjs';
import { useQuery } from 'convex/react';
import { useState } from 'react';
import { api } from '../../../convex/_generated/api';
import { Loading } from '@/components/composed/states';
import LogoCloud from '@/components/landing/logo-cloud-2';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

function OrgPlans() {
  const { isSignedIn, orgId } = useAuth();
  const [creating, setCreating] = useState(false);
  if (!isSignedIn) return <p className="text-muted-foreground">Sign in to create an organization and choose a sponsor plan.</p>;
  return (
    <div className="flex flex-col gap-4">
      <OrganizationSwitcher hidePersonal />
      {!orgId && (creating ? <CreateOrganization routing="hash" /> : <Button variant="outline" className="self-start" onClick={() => setCreating(true)}>Create an organization</Button>)}
      {orgId && <PricingTable for="organization" />}
    </div>
  );
}

export function SponsorsView({ billingEnabled }: { billingEnabled: boolean }) {
  const sponsors = useQuery(api.community.sponsors);
  return (
    <>
      {!sponsors ? <div className="mx-auto max-w-3xl px-4"><Loading rows={1} /></div>
        : sponsors.length ? <LogoCloud logos={sponsors} />
        : <p className="mx-auto w-full max-w-3xl px-4 text-muted-foreground">There are no active sponsors yet.</p>}
      <section className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-12">
        <h2 className="text-2xl">Sponsor plans for organizations</h2>
        {billingEnabled ? <OrgPlans /> : (
          <Alert>
            <AlertTitle>Sponsor plans are not open yet</AlertTitle>
            <AlertDescription>No sponsor plan has been published yet, so no payment can be taken.</AlertDescription>
          </Alert>
        )}
      </section>
    </>
  );
}
