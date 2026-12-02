
import { AuthProvider } from "./contexts/AuthContext";
import Index from "./pages/Index";

const App = () => (
  <AuthProvider>
    <Index embedded />
  </AuthProvider>
);

export default App;
