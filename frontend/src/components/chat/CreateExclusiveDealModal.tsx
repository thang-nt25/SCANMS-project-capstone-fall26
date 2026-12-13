import { ExclusiveOfferModal } from './ExclusiveOfferModal';

interface Props {
  collaboratorId: string;
  collaboratorName: string;
  storeId?: string;
  preferredProductId?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function CreateExclusiveDealModal({
  collaboratorId,
  collaboratorName,
  storeId,
  preferredProductId,
  onClose,
  onSuccess,
}: Props) {
  return (
    <ExclusiveOfferModal
      mode="offer"
      collaborator={{ id: collaboratorId, fullName: collaboratorName }}
      storeId={storeId}
      productId={preferredProductId}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}
