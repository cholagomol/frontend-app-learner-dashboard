import React, { useMemo } from 'react';
import { useIntl } from '@edx/frontend-platform/i18n';
import { AppContext } from '@edx/frontend-platform/react';

import {
  Chip,
  Form,
  FormControl,
  FormControlFeedback,
  FormLabel,
  FormGroup,
  StatefulButton,
  Icon,
  breakpoints,
  useWindowSize,
} from '@openedx/paragon';
import { Close, PersonSearch } from '@openedx/paragon/icons';

import { useMasquerade } from 'data/context';
import { useInitializeLearnerHome } from 'data/hooks';
import messages from './messages';
import './index.scss';

export const MasqueradeBar = () => {
  const { formatMessage } = useIntl();
  const {
    isError, error, isPending,
  } = useInitializeLearnerHome();
  const { authenticatedUser } = React.useContext(AppContext);
  const [masqueradeInput, setMasqueradeInput] = React.useState('');
  const canMasquerade = authenticatedUser?.administrator;
  // Phones get Paragon's small input and button; the spacing that goes with them is in index.scss
  const { width } = useWindowSize();
  const controlSize = width < breakpoints.small.maxWidth ? 'sm' : undefined;
  const { masqueradeUser, setMasqueradeUser } = useMasquerade();
  const handleMasqueradeInputChange = (e) => setMasqueradeInput(e.target.value);
  const handleClearMasquerade = () => {
    setMasqueradeUser(undefined);
    setMasqueradeInput('');
  };
  const handleMasqueradeSubmit = (user) => (e) => {
    setMasqueradeUser(user);
    e.preventDefault();
  };

  const isMasqueradingFailed = !!masqueradeUser && masqueradeInput && isError;
  const isMasqueradingPending = !!masqueradeUser && isPending;
  const isMasquerading = !!masqueradeUser && !isError && !isPending;
  const masqueradeErrorMessage = useMemo(() => {
    if (masqueradeUser && error) {
      return (error.customAttributes?.httpErrorStatus === 404 ? messages.NoStudentFound : messages.UnknownError);
    }
    return null;
  }, [error, masqueradeUser]);

  if (!canMasquerade) { return null; }

  return (
    <div className="w-100 masquerade-bar-wrap">
      <Form className="masquerade-bar w-100">
        {isMasquerading ? (
          <>
            <FormLabel inline className="masquerade-form-label">
              <Icon src={PersonSearch} />
              {formatMessage(messages.ViewingAs)}
            </FormLabel>
            <Chip
              className="masquerade-chip"
              iconAfter={Close}
              onClick={handleClearMasquerade}
            >
              {masqueradeInput}
            </Chip>
          </>
        ) : (
          <>
            <FormLabel inline id="masquerade-form-label" className="masquerade-form-label">
              <Icon src={PersonSearch} />
              {formatMessage(messages.ViewAs)}
            </FormLabel>
            <FormGroup isInvalid={isMasqueradingFailed} className="masquerade-form-input">
              <FormControl
                value={masqueradeInput}
                onChange={handleMasqueradeInputChange}
                floatingLabel={formatMessage(messages.StudentNameInput)}
                aria-labelledby="masquerade-form-label"
                size={controlSize}
              />
              {isMasqueradingFailed && (
                <FormControlFeedback type="invalid" hasIcon={false}>
                  {formatMessage(masqueradeErrorMessage)}
                </FormControlFeedback>
              )}
            </FormGroup>
            <StatefulButton
              disabled={!masqueradeInput?.length}
              variant="brand"
              onClick={handleMasqueradeSubmit(masqueradeInput)}
              labels={{
                default: formatMessage(messages.SubmitButton),
              }}
              className={controlSize ? undefined : 'mr-3'}
              size={controlSize}
              state={isMasqueradingPending ? 'pending' : 'default'}
              type="submit"
            />
          </>
        )}
      </Form>
    </div>
  );
};

export default MasqueradeBar;
