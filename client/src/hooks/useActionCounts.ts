import { useContext } from 'react';
import { ActionCountsContext, type ActionCountsValue } from '../contexts/action-counts-context';

export function useActionCounts(): ActionCountsValue {
  return useContext(ActionCountsContext);
}
