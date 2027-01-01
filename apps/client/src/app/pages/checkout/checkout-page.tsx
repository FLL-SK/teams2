import React from 'react';
import { appPath } from '@teams2/common';
import { Box, Spinner } from 'grommet';
import { useCallback, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAppUser } from '../../components/app-user/use-app-user';
import { BasePage } from '../../components/base-page';
import { ErrorPage } from '../../components/error-page';
import {
  AddressInput,
  RegistrationInput,
  UpdateTeamInput,
  CreateEventRegistrationDocument,
  CreateEventRegistrationMutation,
  CreateEventRegistrationMutationVariables,
  CreateProgramRegistrationDocument,
  CreateProgramRegistrationMutation,
  CreateProgramRegistrationMutationVariables,
  GetEventDocument,
  GetEventQuery,
  GetEventQueryVariables,
  GetProgramDocument,
  GetProgramQuery,
  GetProgramQueryVariables,
  GetTeamDocument,
  GetTeamQuery,
  GetTeamQueryVariables,
  UpdateTeamDocument,
  UpdateTeamMutation,
  UpdateTeamMutationVariables,
} from '../../_generated/graphql';
import { useLazyQuery, useMutation } from '@apollo/client/react';
import { CheckoutBillToAddress } from './components/checkout-billto-address';
import { CheckoutIntro } from './components/checkout-intro';
import { CheckoutReview } from './components/checkout-review';
import { CheckoutSelectEvent } from './components/checkout-select-event';
import { CheckoutSelectProgram } from './components/checkout-select-program';
import { CheckoutShipToAddress } from './components/checkout-shipto-address';
import { CheckoutDetails } from './components/types';
import { CheckoutSuccess } from './components/checkout-success';
import { CheckoutError } from './components/checkout-error';
import { useNotification } from '../../components/notifications/notification-provider';
import { CheckoutConfirmBillToContact } from './components/checkout-confirm-billto-contact';
import { formatFullName } from '../../utils/format-fullname';
import { getEventFees } from '../../utils/get-event-fees';
import { handleMutationErrors, MutationData } from '../../utils/handle_mutation_error';
import { CheckoutSelectType } from './components/checkout-select-type';

type CheckoutStep =
  | 'intro'
  | 'confirm-billto-contact'
  | 'select-item'
  | 'select-type'
  | 'review'
  | 'billto'
  | 'shipto'
  | 'success'
  | 'error';

export function CheckoutPage() {
  const [searchParams] = useSearchParams();
  const [teamId, setTeamId] = useState<string | null>(null);
  const [programId, setProgramId] = useState<string | null>(null);

  const navigate = useNavigate();
  const { notify } = useNotification();
  const { isAdmin, isTeamCoach, user } = useAppUser();
  const [step, setStep] = useState<CheckoutStep>('intro');
  const [checkoutDetails, setCheckoutDetails] = useState<CheckoutDetails>({
    teamId: 'x',
    type: 'NORMAL',
  });
  const [isRegisteringForEvent, setIsRegisteringForEvent] = useState<boolean>(false);
  const [eventHasFees, setEventHasFees] = useState<boolean>(false);
  // turnaj bez poplatkov nepotrebuje fakturačné údaje ani adresy (#339)
  const billingRequired = !isRegisteringForEvent || eventHasFees;

  const [fetchEvent] = useLazyQuery<GetEventQuery, GetEventQueryVariables>(GetEventDocument, {
    fetchPolicy: 'network-only',
  });

  const [fetchProgram] = useLazyQuery<GetProgramQuery, GetProgramQueryVariables>(
    GetProgramDocument,
  );

  const [fetchTeam, { data: teamData, loading: teamLoading, error: teamError }] = useLazyQuery<
    GetTeamQuery,
    GetTeamQueryVariables
  >(GetTeamDocument);

  const [updateTeam] = useMutation<UpdateTeamMutation, UpdateTeamMutationVariables>(
    UpdateTeamDocument,
    {
      onError: (e) => notify.error('Nepodarilo sa aktualizovať tím. ', e.message),
    },
  );

  const [registerTeam4Event] = useMutation<
    CreateEventRegistrationMutation,
    CreateEventRegistrationMutationVariables
  >(CreateEventRegistrationDocument, {
    onError: (e) => notify.error('Nepodarilo sa registrovať tím.', e.message),
  });

  const [registerTeam4Program] = useMutation<
    CreateProgramRegistrationMutation,
    CreateProgramRegistrationMutationVariables
  >(CreateProgramRegistrationDocument, {
    onError: (e) => notify.error('Nepodarilo sa registrovať tím.', e.message),
  });

  const canShop = isAdmin() || isTeamCoach(teamId);
  const team = teamData?.getTeam;

  React.useEffect(() => {
    const tid = searchParams.get('teamId');
    setTeamId(tid);
    setCheckoutDetails((c) => ({ ...c, teamId: tid ?? 'x' }));
    setProgramId(searchParams.get('programId'));
  }, [searchParams]);

  React.useEffect(() => {
    if (teamId) {
      void fetchTeam({
        variables: { id: teamId },
      });
    }
  }, [teamId, fetchTeam, user]);

  React.useEffect(() => {
    if (programId) {
      void fetchProgram({
        variables: { id: programId },
      }).then((r) => {
        if (r.data?.getProgram) {
          const program = r.data.getProgram;
          setCheckoutDetails((c) => ({ ...c, program }));
          setIsRegisteringForEvent(true);
        }
      });
    }
  }, [programId, fetchProgram]);

  const cancel = useCallback(() => navigate(appPath.team(teamId)), [navigate, teamId]);

  /** po výbere turnaja – podľa jeho poplatkov pokračuje fakturačnými údajmi alebo kontrolou */
  const confirmEvent = useCallback(
    async (eventId: string) => {
      const { data, error } = await fetchEvent({ variables: { id: eventId } });
      if (!data?.getEvent) {
        notify.error('Nepodarilo sa načítať turnaj.', error?.message);
        return;
      }
      const hasFees = getEventFees(data.getEvent).length > 0;
      setEventHasFees(hasFees);
      setStep(hasFees ? 'confirm-billto-contact' : 'review');
    },
    [fetchEvent, notify],
  );

  const doCheckout = useCallback(
    async (data: CheckoutDetails) => {
      if (!teamId) {
        notify.error('Tím nie je špecifikovaný.');
        return;
      }
      if (billingRequired && !data.billTo) {
        notify.error('Fakturačná adresa nie je vyplnená.');
        return;
      }
      if (billingRequired && !data.shipTo) {
        notify.error('Doručovacia adresa nie je vyplnená.');
        return;
      }
      const input: RegistrationInput = { type: data.type };
      if (billingRequired) {
        input.billTo = data.billTo;
        input.shipTo = data.shipTo;
      }
      if (input.type === 'CLASS_PACK') {
        input.impactedTeamCount = Number(data.teamsImpacted);
        input.impactedChildrenCount = Number(data.childrenImpacted);
        input.setCount = Number(data.setCount);
      }

      let resultData: MutationData;

      if (isRegisteringForEvent && data.event) {
        const r1 = await registerTeam4Event({
          variables: {
            teamId,
            eventId: data.event.id,
            input,
          },
        });
        resultData = r1.data?.createEventRegistration;
      } else if (data.program) {
        const r2 = await registerTeam4Program({
          variables: {
            teamId,
            programId: data.program.id,
            input,
          },
        });
        resultData = r2.data?.createProgramRegistration;
      } else {
        notify.error('Nepodarilo sa registrovať tím. Nebol určený program alebo turnaj.');
        return;
      }

      if (handleMutationErrors(resultData, 'Nepodarilo sa registrovať tím.', notify.error)) {
        return;
      }

      setStep('success');
    },
    [
      notify,
      registerTeam4Event,
      registerTeam4Program,
      teamId,
      isRegisteringForEvent,
      billingRequired,
    ],
  );

  if (!canShop) {
    return <ErrorPage title={`Nemáte oprávnenie na registráciu tímu na turnaj.`} />;
  }

  if (!teamId || teamError) {
    return <ErrorPage title="Tím nenájdený" error={teamError} />;
  }

  return (
    <BasePage title={`Registrácia tímu: ${team?.name}`}>
      {teamLoading || !team || !user ? (
        <Spinner />
      ) : (
        <Box>
          {step === 'intro' && (
            <CheckoutIntro
              team={team}
              regType={isRegisteringForEvent ? 'EVENT' : 'PROGRAM'}
              nextStep={() =>
                setStep(isRegisteringForEvent ? 'select-item' : 'confirm-billto-contact')
              }
              prevStep={cancel}
            />
          )}
          {step === 'confirm-billto-contact' && (
            <CheckoutConfirmBillToContact
              contact={{
                id: user.id,
                name: formatFullName(user.firstName, user.lastName),
                email: user.username,
                phone: user.phone,
              }}
              details={checkoutDetails}
              nextStep={(data) => {
                setStep(isRegisteringForEvent ? 'billto' : 'select-item');
                setCheckoutDetails(data);
              }}
              prevStep={() => setStep(isRegisteringForEvent ? 'select-item' : 'intro')}
              cancel={cancel}
            />
          )}
          {step === 'select-item' && !isRegisteringForEvent && (
            <CheckoutSelectProgram
              details={checkoutDetails}
              ignorePrograms={team.registrations
                .filter((r) => !r.canceledOn)
                .map((r) => r.programId)}
              onSubmit={(p) => setCheckoutDetails({ ...checkoutDetails, program: p })}
              nextStep={() => setStep('select-type')}
              prevStep={() => setStep('confirm-billto-contact')}
              cancel={cancel}
            />
          )}
          {step === 'select-item' && isRegisteringForEvent && (
            <CheckoutSelectEvent
              details={checkoutDetails}
              ignoreEvents={team.registrations
                .filter((r) => !r.canceledOn && r.eventId)
                .map((r) => r.eventId ?? '')}
              teamRegistrations={team.registrations}
              onSubmit={(e) => setCheckoutDetails({ ...checkoutDetails, event: e })}
              nextStep={() => {
                if (checkoutDetails.event) {
                  void confirmEvent(checkoutDetails.event.id);
                }
              }}
              prevStep={() => setStep('intro')}
              cancel={cancel}
            />
          )}

          {step === 'select-type' && (
            <CheckoutSelectType
              details={checkoutDetails}
              onSubmit={setCheckoutDetails}
              nextStep={() => setStep('billto')}
              prevStep={() => setStep('select-item')}
              cancel={cancel}
            />
          )}
          {step === 'billto' && (
            <CheckoutBillToAddress
              address={checkoutDetails.billTo ?? team.billTo}
              onSubmit={async (a) => {
                const aa: AddressInput = {
                  ...a,
                  contactName: checkoutDetails.billToContact?.name ?? '',
                  email: checkoutDetails.billToContact?.email ?? '',
                  phone: checkoutDetails.billToContact?.phone ?? '',
                };
                await updateTeam({ variables: { id: teamId, input: { billTo: aa } } });
                setCheckoutDetails({ ...checkoutDetails, billTo: aa });
              }}
              nextStep={() => setStep('shipto')}
              prevStep={() =>
                setStep(isRegisteringForEvent ? 'confirm-billto-contact' : 'select-type')
              }
              cancel={cancel}
            />
          )}
          {step === 'shipto' && (
            <CheckoutShipToAddress
              details={checkoutDetails}
              onSubmit={async (a, ub) => {
                const u: UpdateTeamInput = { useBillTo: ub };
                if (a) {
                  u.shipTo = a;
                }
                if (ub) {
                  u.shipTo = checkoutDetails.billTo;
                }
                await updateTeam({ variables: { id: teamId, input: u } });
                setCheckoutDetails({
                  ...checkoutDetails,
                  shipTo: a ? { ...a } : undefined,
                  useBillTo: ub,
                });
              }}
              nextStep={() => setStep('review')}
              prevStep={() => setStep('billto')}
              cancel={cancel}
            />
          )}
          {step === 'review' && (
            <CheckoutReview
              team={team}
              details={checkoutDetails}
              billingRequired={billingRequired}
              prevStep={() => setStep(billingRequired ? 'shipto' : 'select-item')}
              nextStep={() => doCheckout(checkoutDetails)}
              cancel={cancel}
            />
          )}
          {step === 'success' && (
            <CheckoutSuccess
              team={team}
              details={checkoutDetails}
              nextStep={() => navigate(appPath.team(teamId))}
            />
          )}
          {step === 'error' && (
            <CheckoutError
              team={team}
              details={checkoutDetails}
              nextStep={() => navigate(appPath.team(teamId))}
            />
          )}
        </Box>
      )}
    </BasePage>
  );
}
