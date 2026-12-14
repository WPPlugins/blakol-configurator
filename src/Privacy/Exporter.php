<?php
/**
 * Personal-data exporter for customer CONFIGURATIONs.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Privacy;
use Blakol\Configurator\Database\Repository\ConfigurationRepository;
use Blakol\Configurator\Database\Repository\FieldRepository;
use Blakol\Configurator\Database\Repository\FormRepository;
use Blakol\Configurator\Domain\Configuration;
defined( 'ABSPATH' ) || exit;
final class Exporter {
	public const EXPORTER_ID = 'blakol-configurator';
	public const PAGE_SIZE = 50;
	public static function personal_data_statuses(): array {
		return (array) apply_filters(
			'blakol_cfw_personal_data_statuses',
			array(
				Configuration::STATUS_DRAFT,
				Configuration::STATUS_IN_CART,
				Configuration::STATUS_ORDERED,
				Configuration::STATUS_ABANDONED,
			)
		);
	}
	private ConfigurationRepository $configurations;
	private FormRepository $forms;
	private FieldRepository $fields;
	public function __construct(
		ConfigurationRepository $configurations,
		FormRepository $forms,
		FieldRepository $fields
	) {
		$this->configurations = $configurations;
		$this->forms          = $forms;
		$this->fields         = $fields;
	}
	public function register(): void {
		add_filter( 'wp_privacy_personal_data_exporters', array( $this, 'register_exporter' ) );
	}
	public function register_exporter( $exporters ): array {
		$exporters                      = is_array( $exporters ) ? $exporters : array();
		$exporters[ self::EXPORTER_ID ] = array(
			'exporter_friendly_name' => __( 'Blakol Configurator', 'blakol-configurator' ),
			'callback'               => array( $this, 'export' ),
		);
		return $exporters;
	}
	public function export( string $email_address, int $page = 1 ): array {
		$user = get_user_by( 'email', $email_address );
		if ( ! $user || ! $user->ID ) {
			return array(
				'data' => array(),
				'done' => true,
			);
		}
		$configurations = $this->configurations->find_by_user_paged(
			(int) $user->ID,
			self::personal_data_statuses(),
			$page,
			self::PAGE_SIZE
		);
		$data = array();
		foreach ( $configurations as $config ) {
			$data[] = array(
				'group_id'    => 'blakol_cfw_configurations',
				'group_label' => __( 'Product configurations', 'blakol-configurator' ),
				'item_id'     => 'blakol-cfw-configuration-' . (int) $config->id(),
				'data'        => $this->build_item( $config ),
			);
		}
		return array(
			'data' => $data,
			'done' => count( $configurations ) < self::PAGE_SIZE,
		);
	}
	private function build_item( Configuration $config ): array {
		$rows = array();
		$form         = $this->forms->find( $config->form_id() );
		$product      = get_post( $config->product_id() );
		$product_name = $product instanceof \WP_Post ? $product->post_title : '';
		$rows[] = array(
			'name'  => __( 'Reference', 'blakol-configurator' ),
			'value' => $config->uuid(),
		);
		$rows[] = array(
			'name'  => __( 'Status', 'blakol-configurator' ),
			'value' => $config->status(),
		);
		$rows[] = array(
			'name'  => __( 'FORM', 'blakol-configurator' ),
			'value' => null !== $form ? $form->name() : sprintf( '#%d', $config->form_id() ),
		);
		$rows[] = array(
			'name'  => __( 'Product', 'blakol-configurator' ),
			'value' => '' !== $product_name ? $product_name : sprintf( '#%d', $config->product_id() ),
		);
		if ( null !== $config->calculated_price() ) {
			$rows[] = array(
				'name'  => __( 'Calculated price', 'blakol-configurator' ),
				'value' => (string) $config->calculated_price(),
			);
		}
		$rows[] = array(
			'name'  => __( 'Created', 'blakol-configurator' ),
			'value' => $config->created_at()->format( 'c' ),
		);
		$rows[] = array(
			'name'  => __( 'Updated', 'blakol-configurator' ),
			'value' => $config->updated_at()->format( 'c' ),
		);
		$label_by_key = array();
		if ( null !== $form ) {
			foreach ( $this->fields->find_runtime_fields( $form->id() ) as $field ) {
				$label_by_key[ $field->field_key() ] = (string) $field->label();
			}
		}
		foreach ( $config->values_data() as $key => $value ) {
			$key    = (string) $key;
			$rows[] = array(
				'name'  => isset( $label_by_key[ $key ] ) && '' !== $label_by_key[ $key ]
					? $label_by_key[ $key ]
					: $key,
				'value' => self::stringify_value( $value ),
			);
		}
		return $rows;
	}
	private static function stringify_value( $value ): string {
		if ( is_scalar( $value ) ) {
			return (string) $value;
		}
		if ( is_array( $value ) ) {
			$encoded = wp_json_encode( $value );
			return false === $encoded ? '' : $encoded;
		}
		return '';
	}
}
