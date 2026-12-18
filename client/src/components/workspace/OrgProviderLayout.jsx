
import { Outlet } from 'react-router-dom';
import { OrgProvider } from '../../context/OrgContext';

export function OrgProviderLayout() {
  return (
    <OrgProvider>
      <Outlet />
    </OrgProvider>
  );
}
