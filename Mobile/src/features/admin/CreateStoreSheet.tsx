import { useState } from "react";
import { Button, Caption, ErrorNotice, Field } from "../../components/ui";
import { BottomSheet } from "../../components/BottomSheet";
import { RegionPicker } from "../addresses/RegionPicker";
import { SelectField } from "../common/SelectField";
import { ImageUploadField } from "../common/ImageUploadField";
import { useCommand } from "../common/shared";
import { StoreInput } from "./store-input";
import { validateInput } from "../../utils/validate-input";

const storeCategories = [
  "Mỹ phẩm & Chăm sóc da chuyên sâu",
  "Thời trang & May mặc thể thao năng động",
  "Dinh dưỡng, Thảo mộc & Sức khỏe thiên nhiên",
  "Thiết bị gia dụng & Đồ bếp thông minh",
].map(name => ({ value: name, label: name }));
export function CreateStoreSheet({ close }: { close(): void }) {
  const command = useCommand();
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [draft, setDraft] = useState({
    name: "",
    categoryName: "",
    description: "",
    logoUrl: "",
    contactName: "",
    contactPhone: "",
    detailAddress: "",
    provinceCode: "",
    provinceName: "",
    districtCode: "",
    districtName: "",
    wardCode: "",
    wardName: "",
  });
  return (
    <BottomSheet
      title="Tạo cửa hàng nội bộ"
      close={() => {
        if (!command.busy) close();
      }}
    >
      <Caption>
        Admin khởi tạo nhãn hàng và kho xuất. Sau đó tạo hoặc phân công quản lý
        tại mục Nhân sự.
      </Caption>
      <Field
        label="Tên nhãn hàng *"
        maxLength={200}
        value={draft.name}
        editable={!command.busy}
        onChangeText={(name) => setDraft((old) => ({ ...old, name }))}
      />
      <SelectField
        label="Ngành hàng cố định *"
        value={draft.categoryName}
        disabled={command.busy}
        options={storeCategories}
        onChange={(categoryName) =>
          setDraft((old) => ({ ...old, categoryName }))
        }
      />
      <Field
        label="Mô tả nhãn hàng"
        maxLength={1000}
        value={draft.description}
        multiline
        editable={!command.busy}
        onChangeText={(description) =>
          setDraft((old) => ({ ...old, description }))
        }
      />
      <ImageUploadField
        label="Logo cửa hàng"
        url={draft.logoUrl}
        disabled={command.busy}
        onUploaded={(logoUrl) => setDraft((old) => ({ ...old, logoUrl }))}
        onBusyChange={setUploadingLogo}
      />
      <Field
        label="Người liên hệ kho *"
        maxLength={150}
        value={draft.contactName}
        editable={!command.busy}
        onChangeText={(contactName) =>
          setDraft((old) => ({ ...old, contactName }))
        }
      />
      <Field
        label="Số điện thoại kho *"
        maxLength={20}
        value={draft.contactPhone}
        keyboardType="phone-pad"
        editable={!command.busy}
        onChangeText={(contactPhone) =>
          setDraft((old) => ({ ...old, contactPhone }))
        }
      />
      <RegionPicker
        value={draft}
        disabled={command.busy}
        onChange={(region) =>
          setDraft((old) => ({
            ...old,
            provinceCode: region.provinceCode || "",
            provinceName: region.provinceName || "",
            districtCode: region.districtCode || "",
            districtName: region.districtName || "",
            wardCode: region.wardCode || "",
            wardName: region.wardName || "",
          }))
        }
      />
      <Field
        label="Số nhà, đường của kho *"
        maxLength={300}
        value={draft.detailAddress}
        editable={!command.busy}
        onChangeText={(detailAddress) =>
          setDraft((old) => ({ ...old, detailAddress }))
        }
      />
      <ErrorNotice error={command.error} />
      <Button
        title="Tạo cửa hàng"
        disabled={uploadingLogo}
        loading={command.busy}
        onPress={() =>
          void command.execute(
            "/stores",
            "POST",
            () => validateInput(StoreInput, draft),
            close,
          )
        }
      />
    </BottomSheet>
  );
}
