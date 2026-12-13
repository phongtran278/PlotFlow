const market = "https://market.vinhomes.vn";
const projectUrl = `${market}/du-an/vinhomes-green-paradise-can-gio`;
const greenBayUrl = `${market}/phan-khu/the-green-bay-vinhomes-green-paradise`;
const havenBayUrl = `${market}/phan-khu/the-haven-bay-vinhomes-green-paradise`;
const planningUrl = `${market}/blog/kham-pha-vinhomes-green-paradise-sieu-do-thi-lan-bien-can-gio-2-870ha-voi-3-mat-giap-bien-hot-nhat-t`;

function marketImage(id, alt) {
  return { src: `${market}/photo/get/${id}/450x300/image.jpg?ext=webp`, alt };
}

export const greenParadiseInformation = {
  sourceUrl: projectUrl,
  introduction: "Đô thị biển tại Cần Giờ, TP.HCM, được quy hoạch kết hợp nhà ở, du lịch, nghỉ dưỡng, giải trí và chăm sóc sức khỏe.",
  hero: marketImage(
    "vhBCEBmClEqNlsCP6pWn9TLWymSqeJCWHOK7OIdCsk3mDJQr5WS4XloexT5e_EDd8wGYUFS_u4OhCv9KNUN7qfpA%3D%3D",
    "Phối cảnh giới thiệu Vinhomes Green Paradise",
  ),
  facts: [
    { label: "Tổng diện tích", value: "2.870 ha" },
    { label: "Quy mô phát triển", value: "4 khu" },
    { label: "Khởi công", value: "Quý II/2025" },
    { label: "Tiến độ", value: "Đang xây dựng" },
    { label: "Hình thức sở hữu", value: "Lâu dài hoặc có thời hạn, tùy sản phẩm" },
    { label: "Mật độ xây dựng", value: "Đang cập nhật trên Vinhomes Market" },
  ],
  highlights: [
    { name: "Đô thị biển đa chức năng", text: "Kết hợp khu ở với các điểm đến về văn hóa, thương mại, giải trí, thể thao và nghỉ dưỡng." },
    { name: "Định hướng ESG++", text: "Vinhomes định hướng phát triển dự án theo mô hình đô thị xanh, thông minh, sinh thái và tái sinh." },
  ],
  zones: [
    {
      name: "Vịnh Ngọc",
      label: "The Green Bay",
      text: "Khu ở sinh thái chú trọng không gian xanh, nghỉ dưỡng và chăm sóc sức khỏe. Vinhomes Market giới thiệu nhà liền kề, biệt thự song lập và biệt thự đơn lập.",
      image: marketImage(
        "vhBX8w9scexy0SNIBea42Qupkeh46UMEuN39VA9sEEsCUHjRMH7UfXpE3gAQtwPhYJWnCcCXmkW3DpoZagFsVRkA%3D%3D",
        "Phối cảnh nhìn từ trên cao của Vịnh Ngọc",
      ),
      url: greenBayUrl,
    },
    {
      name: "Vịnh Tiên",
      label: "The Haven Bay",
      text: "Khu vui chơi, thể thao và nghỉ dưỡng, với nhà liền kề, biệt thự song lập và biệt thự đơn lập được giới thiệu trên Vinhomes Market.",
      image: marketImage(
        "vh2YKhZPttaUoDxdzK28a8c-dXnueN4R3GtdQTOEphQyHLj29EYPamDb2K06Kom5Dnomk5IB5cTl0ovqRfkJ5Frw%3D%3D",
        "Phối cảnh công viên Welcome Park ở Vịnh Tiên",
      ),
      url: havenBayUrl,
    },
    {
      name: "Mũi Danh Vọng",
      label: "The Paradise",
      text: "Theo định hướng quy hoạch, khu này tập trung các chức năng cảng, tài chính và công nghệ.",
      url: planningUrl,
    },
    {
      name: "Đảo Mặt Trời",
      label: "The Grand Island",
      text: "Theo định hướng quy hoạch, đây là không gian lễ hội và du lịch biển.",
      url: planningUrl,
    },
  ],
  location: "Dự án nằm ở khu vực Cần Giờ, TP.HCM, giáp không gian biển Đông và hệ sinh thái rừng ngập mặn. Theo địa giới trước sắp xếp, dự án thuộc xã Long Hòa và thị trấn Cần Thạnh.",
  connections: [
    { name: "Đường sắt Bến Thành – Cần Giờ", text: "Tuyến đường sắt tốc độ cao được giới thiệu với mục tiêu kết nối trung tâm TP.HCM và Cần Giờ sau khi hoàn thành." },
    { name: "Cầu Cần Giờ", text: "Hạng mục kết nối đường bộ được Vinhomes Market nêu trong định hướng hạ tầng khu vực." },
    { name: "Tuyến vượt biển Cần Giờ – Vũng Tàu", text: "Kết nối liên vùng theo định hướng phát triển hạ tầng, gồm các đoạn cầu và hầm vượt biển." },
  ],
  amenities: [
    { name: "VinWonders Cần Giờ", text: "Quần thể vui chơi giải trí quy hoạch khoảng 122 ha, gồm các công viên chủ đề và công viên nước." },
    { name: "Nhà hát Sóng Xanh", text: "Tổ hợp biểu diễn và hội nghị, có hai nhà hát với tổng sức chứa dự kiến 5.000 chỗ.", image: marketImage(
      "vhlCtJhtfhUiN6D1koSzTpVwDKDK8nMpjeDV4XMyTX0-nPGDv-_B9t_zXJVhlw-Ll0yCFA-CVlzjG_6zQwizZWBA%3D%3D",
      "Phối cảnh Nhà hát Sóng Xanh",
    ) },
    { name: "Landmark Harbour", text: "Cảng tàu du lịch và du thuyền quốc tế theo quy hoạch." },
    { name: "Hai sân golf 18 lỗ", text: "Hai sân East – Sunrise và West – Sunset được giới thiệu trong nhóm tiện ích thể thao." },
    { name: "Vinmec Cần Giờ", text: "Bệnh viện đa khoa quốc tế trong quy hoạch dịch vụ y tế của đô thị." },
    { name: "Vin New Horizon", text: "Mô hình đô thị hưu trí gắn với chăm sóc sức khỏe và sinh hoạt cộng đồng." },
  ],
  documents: [
    { name: "Tài liệu và chính sách theo quỹ căn", text: "Xem tài liệu theo Vịnh Ngọc, Vịnh Tiên và các đợt công bố trên trang dự án.", url: projectUrl },
    { name: "Tài liệu và mặt bằng Vịnh Ngọc", text: "Trang phân khu The Green Bay trên Vinhomes Market.", url: greenBayUrl },
    { name: "Tài liệu và mặt bằng Vịnh Tiên", text: "Trang phân khu The Haven Bay trên Vinhomes Market.", url: havenBayUrl },
  ],
  legal: [
    { name: "Hồ sơ Công ty Cổ phần Đô thị Du lịch Cần Giờ", text: "Danh mục tài liệu pháp lý do Vinhomes Market đăng tải.", url: `${market}/blog/tai-lieu/vinhomes-green-paradise-cong-ty-co-phan-do-thi-du-lich-can-gio` },
    { name: "Hồ sơ pháp lý Vinhomes Green Paradise", text: "Tra cứu hồ sơ theo danh mục công bố của dự án.", url: `${market}/blog/tai-lieu/vinhomes-can-gio` },
  ],
  faq: [
    { question: "Dự án nằm ở đâu?", answer: "Tại khu vực Cần Giờ, TP.HCM, trên địa bàn Long Hòa và Cần Thạnh theo địa giới trước sắp xếp." },
    { question: "Vịnh Ngọc và Vịnh Tiên có loại nhà nào?", answer: "Vinhomes Market giới thiệu nhà liền kề, biệt thự song lập và biệt thự đơn lập ở cả hai khu." },
    { question: "Xem giá và chính sách của từng căn ở đâu?", answer: "Tra cứu quỹ căn và tài liệu áp dụng trên Vinhomes Market. Giá, điều kiện và hình thức sở hữu có thể khác nhau theo căn và đợt công bố." },
  ],
};
