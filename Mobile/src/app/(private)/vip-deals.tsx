import { routeScreen } from "../../navigation/router";
import { DealsScreen } from "../../features/deals/DealsScreen";
export default routeScreen("Deals", ({ route }) => <DealsScreen dealId={route.params?.dealId} storeId={route.params?.storeId} collaboratorId={route.params?.collaboratorId} />, false);
