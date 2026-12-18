
import { Outlet } from 'react-router-dom';
import { DemoProvider } from '../../context/DemoContext';

export function DemoRouteLayout() {
  return (
    <DemoProvider>
      <Outlet />
    </DemoProvider>
  );
}
