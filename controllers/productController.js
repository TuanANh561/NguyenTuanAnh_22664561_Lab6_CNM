const { randomUUID } = require("crypto");
const fs = require("fs");
const path = require("path");
const docClient = require("../config/dynamodb");
const { PutCommand, ScanCommand, DeleteCommand, GetCommand, UpdateCommand } = require("@aws-sdk/lib-dynamodb");

const TABLE = process.env.DYNAMODB_TABLE;

exports.getAllProducts = async (req, res) => {
  try {
    const keyword = req.query.keyword || "";

    const data = await docClient.send(
      new ScanCommand({ TableName: TABLE })
    );

    let products = data.Items || [];

    if (keyword) {
      products = products.filter(p =>
        p.name.toLowerCase().includes(keyword.toLowerCase())
      );
    }

    res.render("products/index", {
      products,
      keyword
    });
  } catch (err) {
    console.error(err);
    res.send("Lỗi load dữ liệu");
  }
};

exports.showAddForm = (req, res) => res.render("products/add");

exports.addProduct = async (req, res) => {
  const { name, price, unit_in_stock } = req.body;
  const imageUrl = "/uploads/" + req.file.filename;

  await docClient.send(new PutCommand({
    TableName: TABLE,
    Item: {
      id: randomUUID(),
      name,
      price: Number(price),
      unit_in_stock: Number(unit_in_stock),
      url_image: imageUrl
    }
  }));

  res.redirect("/");
};

exports.showEditForm = async (req, res) => {
  const data = await docClient.send(new GetCommand({
    TableName: TABLE,
    Key: { id: req.params.id }
  }));
  res.render("products/edit", { product: data.Item });
};

exports.updateProduct = async (req, res) => {
  try {
    const { name, price, unit_in_stock, url_image_old } = req.body;

    let imagePath = url_image_old;

    // nếu có upload ảnh mới
    if (req.file) {
      imagePath = "/uploads/" + req.file.filename;

      // xóa ảnh cũ
      if (url_image_old) {
        const oldImagePath = path.join(__dirname, "..", "public", url_image_old);

        fs.unlink(oldImagePath, (err) => {
          if (err) {
            console.log("Không xóa được ảnh cũ:", err.message);
          } else {
            console.log("Đã xóa ảnh cũ");
          }
        });
      }
    }

    const params = {
      TableName: TABLE,
      Key: { id: req.params.id },
      UpdateExpression: "SET #n = :n, price = :p, unit_in_stock = :u, url_image = :i",
      ExpressionAttributeNames: { "#n": "name" },
      ExpressionAttributeValues: {
        ":n": name,
        ":p": Number(price),
        ":u": Number(unit_in_stock),
        ":i": imagePath
      }
    };

    await docClient.send(new UpdateCommand(params));
    res.redirect("/");
  } catch (err) {
    console.error(err);
    res.send("Lỗi update");
  }
};

exports.deleteProduct = async (req, res) => {
  try {
    // lấy product trước
    const data = await docClient.send(new GetCommand({
      TableName: TABLE,
      Key: { id: req.params.id }
    }));

    const product = data.Item;

    // xóa ảnh
    if (product?.url_image) {
      const filePath = path.join(__dirname, "..", "public", product.url_image);

      fs.unlink(filePath, (err) => {
        if (err) console.log("Không xóa được ảnh:", err.message);
      });
    }

    // xóa DB
    await docClient.send(new DeleteCommand({
      TableName: TABLE,
      Key: { id: req.params.id }
    }));

    res.redirect("/");
  } catch (err) {
    console.error(err);
    res.send("Lỗi delete");
  }
};